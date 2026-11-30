/**
 * lib/ai.ts
 * Core hybrid inference module for ConsentGuard.
 * All AI calls run in the side panel page (window context), never in the service worker.
 *
 * Uses Firebase AI Logic (`firebase/ai`) hybrid inference (`InferenceMode.PREFER_ON_DEVICE`,
 * `ONLY_ON_DEVICE`, `ONLY_IN_CLOUD`) with `inCloudParams` & `onDeviceParams`, plus Chrome's
 * Built-in AI Prompt API (`LanguageModel` / fallback `window.ai.languageModel`).
 * See docs/DECISIONS.md for verified SDK details.
 */

import {
  getGenerativeModel,
  InferenceMode as SdkInferenceMode,
  InferenceSource,
  type ModelParams,
  type ObjectSchema,
  type ArraySchema,
  type LanguageModelCreateOptions,
} from 'firebase/ai';
import {
  FirebaseAppCheckError,
  getFirebaseAI,
  hasFirebaseConfig,
  verifyFirebaseAppCheck,
} from './firebase.js';
import { remoteConfig } from './remoteConfig.js';
import { trackStats } from './stats.js';
import { debugLog } from './debug.js';
import type {
  AiMeta,
  InferenceMode,
  ModelAvailability,
  PathReason,
} from '../types/index.js';

export type TaskKind = 'policy-extract' | 'pii-contextual' | 'request-draft';

const CLOUD_MODEL = 'gemini-3.5-flash-lite';
const MIN_CLOUD_GENERATION_TIMEOUT_MS = 45_000;
const TEXT_MODEL_OPTIONS = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
} satisfies LanguageModelCreateOptions;

// --- Chrome Built-in AI Prompt API declarations (Chrome 138+ LanguageModel + legacy window.ai) ---

interface ChromeLanguageModelSession {
  prompt: (text: string, options?: { signal?: AbortSignal }) => Promise<string>;
  destroy: () => void;
}

interface DownloadProgressEvent extends Event {
  loaded: number;
  total?: number;
}

interface DownloadMonitor {
  addEventListener(
    type: string,
    listener: (e: DownloadProgressEvent) => void
  ): void;
}

interface ChromeLanguageModelAPI {
  availability: (options?: typeof TEXT_MODEL_OPTIONS) => Promise<ModelAvailability>;
  create: (options?: Partial<typeof TEXT_MODEL_OPTIONS> & {
    initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    systemPrompt?: string;
    monitor?: (m: DownloadMonitor) => void;
    signal?: AbortSignal;
  }) => Promise<ChromeLanguageModelSession>;
}

interface LegacyWindowAiCapabilities {
  available: 'readily' | 'after-download' | 'no';
}

declare global {
  interface Window {
    LanguageModel?: ChromeLanguageModelAPI;
    ai?: {
      languageModel?: {
        capabilities: () => Promise<LegacyWindowAiCapabilities>;
        create: (options?: {
          systemPrompt?: string;
          monitor?: (m: DownloadMonitor) => void;
        }) => Promise<ChromeLanguageModelSession>;
      };
    };
  }
}

export class ModelUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModelUnavailableError';
  }
}

export class CloudConsentRequiredError extends Error {
  constructor(message = 'Cloud consent is required before sending text to Gemini.') {
    super(message);
    this.name = 'CloudConsentRequiredError';
  }
}

export async function checkAvailability(): Promise<ModelAvailability> {
  try {
    if (typeof window !== 'undefined' && window.LanguageModel?.availability) {
      return await window.LanguageModel.availability(TEXT_MODEL_OPTIONS);
    }
    if (typeof window !== 'undefined' && window.ai?.languageModel?.capabilities) {
      const caps = await window.ai.languageModel.capabilities();
      if (caps.available === 'readily') return 'available';
      if (caps.available === 'after-download') return 'downloadable';
      return 'unavailable';
    }
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Triggers Gemini Nano download with progress updates (must be called from user gesture). */
export async function downloadOnDeviceModel(
  onProgress: (pct: number) => void
): Promise<ModelAvailability> {
  const monitor = (m: DownloadMonitor) => {
    m.addEventListener('downloadprogress', (e) => {
      const pct = Math.min(100, Math.max(0, Math.round(e.loaded * 100)));
      onProgress(pct);
    });
  };

  if (typeof window !== 'undefined' && window.LanguageModel?.create) {
    const session = await window.LanguageModel.create({ ...TEXT_MODEL_OPTIONS, monitor });
    session.destroy();
    return checkAvailability();
  }

  if (typeof window !== 'undefined' && window.ai?.languageModel?.create) {
    const session = await window.ai.languageModel.create({ monitor });
    session.destroy();
    return checkAvailability();
  }

  throw new ModelUnavailableError('On-device Prompt API is not supported in this browser.');
}

// --- Cloud rate limiter ---

async function getCloudCallCount(): Promise<number> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['cloudCallsThisHour', 'cloudCallsResetAt'], (res) => {
      const resetAt = (res.cloudCallsResetAt as number | undefined) ?? 0;
      const now = Date.now();
      if (now - resetAt > 60 * 60 * 1000) {
        resolve(0);
      } else {
        resolve((res.cloudCallsThisHour as number | undefined) ?? 0);
      }
    });
  });
}

async function incrementCloudCallCount(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['cloudCallsThisHour', 'cloudCallsResetAt'], (res) => {
      const resetAt = (res.cloudCallsResetAt as number | undefined) ?? 0;
      const now = Date.now();
      let count = (res.cloudCallsThisHour as number | undefined) ?? 0;
      let newResetAt = resetAt;
      if (now - resetAt > 60 * 60 * 1000) {
        count = 0;
        newResetAt = now;
      }
      chrome.storage.local.set(
        { cloudCallsThisHour: count + 1, cloudCallsResetAt: newResetAt },
        resolve
      );
    });
  });
}

// --- Pure local Prompt API execution (used for pii-contextual and offline/unconfigured on-device) ---

async function runPromptApiLocal(
  prompt: string,
  systemPrompt: string,
  signal?: AbortSignal
): Promise<string> {
  if (typeof window !== 'undefined' && window.LanguageModel?.create) {
    const session = await window.LanguageModel.create({
      ...TEXT_MODEL_OPTIONS,
      initialPrompts: [{ role: 'system', content: systemPrompt }],
      signal,
    });
    try {
      return await session.prompt(prompt, { signal });
    } finally {
      session.destroy();
    }
  }

  if (typeof window !== 'undefined' && window.ai?.languageModel?.create) {
    const session = await window.ai.languageModel.create({ systemPrompt });
    try {
      return await session.prompt(prompt, { signal });
    } finally {
      session.destroy();
    }
  }

  throw new ModelUnavailableError('On-device model is unavailable on this device.');
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// --- Routing decision (pure function, unit testable) ---

export interface RoutingDecision {
  path: 'on-device' | 'cloud';
  reason: PathReason;
}

export function decideRoute(
  mode: InferenceMode,
  taskKind: TaskKind,
  tokenCount: number,
  availability: ModelAvailability,
  isOnline = true,
  maxOnDeviceTokens = remoteConfig.onDeviceMaxTokens
): RoutingDecision {
  // PII contextual is ALWAYS on-device (C8)
  if (taskKind === 'pii-contextual') {
    return { path: 'on-device', reason: 'local-only-task' };
  }

  if (mode === 'cloud-only') {
    return { path: 'cloud', reason: 'user-setting' };
  }

  if (mode === 'on-device-only') {
    return { path: 'on-device', reason: 'user-setting' };
  }

  if (!isOnline) {
    return { path: 'on-device', reason: 'offline' };
  }

  if (availability !== 'available') {
    return { path: 'cloud', reason: 'model-unavailable' };
  }

  if (mode !== 'prefer-on-device' && tokenCount > maxOnDeviceTokens) {
    return { path: 'cloud', reason: 'input-too-long' };
  }

  return { path: 'on-device', reason: 'model-available' };
}

// --- Firebase AI Logic hybrid inference (on-device preferred + cloud fallback) ---

type StructuredSchema = ObjectSchema | ArraySchema;

async function runViaFirebaseAI(
  prompt: string,
  timeoutMs: number,
  sdkMode: SdkInferenceMode,
  schema?: StructuredSchema,
  signal?: AbortSignal
): Promise<{ text: string; inferenceSource: InferenceSource }> {
  const ai = getFirebaseAI();

  const limit = remoteConfig.cloudCallsPerHour;
  const count = await getCloudCallCount();
  let effectiveMode: SdkInferenceMode = sdkMode;

  if (count >= limit) {
    if (sdkMode === SdkInferenceMode.ONLY_IN_CLOUD) {
      throw new Error(`Cloud rate limit reached (${limit} calls/hour). Try again later.`);
    }
    if (sdkMode === SdkInferenceMode.PREFER_ON_DEVICE) {
      // Rate limit reached: force strictly on-device without silent cloud fallback
      effectiveMode = SdkInferenceMode.ONLY_ON_DEVICE;
    }
  }

  const inCloudParams: ModelParams = {
    model: CLOUD_MODEL,
    ...(schema
      ? {
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: schema,
          },
        }
      : {}),
  };

  const model = getGenerativeModel(
    ai,
    effectiveMode === SdkInferenceMode.ONLY_IN_CLOUD
      ? {
          mode: SdkInferenceMode.ONLY_IN_CLOUD,
          inCloudParams,
        }
      : {
          mode: effectiveMode,
          inCloudParams,
          onDeviceParams: { createOptions: { ...TEXT_MODEL_OPTIONS, signal } },
        }
  );

  const cloudOnly = effectiveMode === SdkInferenceMode.ONLY_IN_CLOUD;
  if (cloudOnly) {
    await withTimeout(verifyFirebaseAppCheck(), timeoutMs, 'Firebase App Check');
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const generationTimeoutMs = cloudOnly ? Math.max(timeoutMs, MIN_CLOUD_GENERATION_TIMEOUT_MS) : timeoutMs;
  const result = await withTimeout(
    model.generateContent(prompt, { timeout: generationTimeoutMs, signal }).catch((error: unknown) => {
      if (error instanceof Error && /app\s*check/i.test(error.message)) {
        throw new FirebaseAppCheckError(undefined, error);
      }
      throw error;
    }),
    generationTimeoutMs,
    cloudOnly ? 'Cloud analysis' : 'AI generation'
  );

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const inferenceSource = result.response.inferenceSource ??
    (effectiveMode === SdkInferenceMode.ONLY_ON_DEVICE
      ? InferenceSource.ON_DEVICE
      : InferenceSource.IN_CLOUD);
  if (inferenceSource !== InferenceSource.ON_DEVICE) {
    await incrementCloudCallCount();
  }

  return {
    text: result.response.text(),
    inferenceSource,
  };
}

// --- Main runTask API ---

export async function runTask(
  task: TaskKind,
  prompt: string,
  opts: {
    mode: InferenceMode;
    cloudConsentGiven?: boolean;
    schema?: StructuredSchema;
    signal?: AbortSignal;
    onProgress?: (p: number) => void;
  }
): Promise<{ text: string; meta: AiMeta }> {
  const { mode, cloudConsentGiven = false, schema, signal, onProgress } = opts;
  const timeoutMs = remoteConfig.aiTimeoutMs;
  const maxOnDeviceTokens = remoteConfig.onDeviceMaxTokens;
  const tokenCount = Math.ceil(prompt.length / 4);
  const availability = await checkAvailability();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const hasModernPromptApi = typeof window !== 'undefined' && Boolean(window.LanguageModel?.create);

  const decision = decideRoute(
    mode,
    task,
    tokenCount,
    availability,
    isOnline,
    maxOnDeviceTokens
  );

  const start = Date.now();
  debugLog('runTask routing:', { task, mode, tokenCount, availability, decision });

  // 1. Strict local-only task: PII contextual never touches the cloud (C8)
  if (task === 'pii-contextual') {
    if (availability !== 'available') {
      throw new ModelUnavailableError('On-device model unavailable for contextual PII scan.');
    }
    onProgress?.(20);
    const text = await withTimeout(
      runPromptApiLocal(
        prompt,
        'You identify personal data in text. Return ONLY a valid JSON array.',
        signal
      ),
      timeoutMs,
      'On-device PII scan'
    );
    onProgress?.(100);
    const ms = Date.now() - start;
    trackStats('on-device');
    return { text, meta: { path: 'on-device', reason: 'local-only-task', ms } };
  }

  let cloudReason = decision.reason;
  if (decision.path === 'on-device') {
    if (availability !== 'available') {
      throw new ModelUnavailableError('Gemini Nano is not ready for on-device text analysis.');
    }

    let lastError: unknown;
    const canUseFirebaseHybrid = isOnline && hasFirebaseConfig() && hasModernPromptApi;
    const allowAutomaticFallback = mode === 'auto' && cloudConsentGiven;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        onProgress?.(attempt === 0 ? 15 : 25);

        if (canUseFirebaseHybrid && attempt === 0) {
          const res = await runViaFirebaseAI(
            prompt,
            timeoutMs,
            allowAutomaticFallback
              ? SdkInferenceMode.PREFER_ON_DEVICE
              : SdkInferenceMode.ONLY_ON_DEVICE,
            schema,
            signal
          );
          onProgress?.(100);
          const ms = Date.now() - start;
          const usedOnDevice = res.inferenceSource === InferenceSource.ON_DEVICE;
          const path = usedOnDevice ? 'on-device' : 'cloud';
          trackStats(path);
          return {
            text: res.text,
            meta: {
              path,
              reason: usedOnDevice ? decision.reason : 'model-unavailable',
              ms,
            },
          };
        }

        // The direct Chrome API can also recover from a Firebase on-device adapter error.
        const text = await withTimeout(
          runPromptApiLocal(
            prompt,
            'You are a privacy policy analyst. Follow the formatting rules strictly.',
            signal
          ),
          timeoutMs,
          'On-device inference'
        );
        onProgress?.(100);
        const ms = Date.now() - start;
        trackStats('on-device');
        return { text, meta: { path: 'on-device', reason: decision.reason, ms } };
      } catch (err) {
        lastError = err;
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        debugLog(`On-device attempt ${attempt + 1} failed:`, err);
      }
    }

    if (mode === 'on-device-only' || !isOnline) {
      throw lastError instanceof Error
        ? lastError
        : new ModelUnavailableError('On-device inference failed.');
    }

    cloudReason = 'on-device-error';
    if (lastError instanceof Error) {
      if (/timed out|timeout/i.test(lastError.message)) cloudReason = 'timeout-fallback';
      else if (lastError.name === 'QuotaExceededError') cloudReason = 'input-too-long';
      else if (lastError instanceof ModelUnavailableError) cloudReason = 'model-unavailable';
    }
  }

  if (!isOnline) throw new Error('Cloud analysis needs an internet connection.');
  if (!cloudConsentGiven) throw new CloudConsentRequiredError();

  // Cloud inference, including fallback from a local attempt.
  onProgress?.(30);
  if (!hasFirebaseConfig()) {
    throw new Error('Firebase configuration missing. Add Firebase credentials to .env for cloud inference.');
  }

  const cloudRes = await runViaFirebaseAI(
    prompt,
    timeoutMs,
    SdkInferenceMode.ONLY_IN_CLOUD,
    schema,
    signal
  );
  onProgress?.(100);
  const ms = Date.now() - start;
  trackStats('cloud');
  return {
    text: cloudRes.text,
    meta: { path: 'cloud', reason: cloudReason, ms },
  };
}
