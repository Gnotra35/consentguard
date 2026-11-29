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
  type ObjectSchema,
  type ArraySchema,
} from 'firebase/ai';
import { getFirebaseAI, hasFirebaseConfig } from './firebase.js';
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

const CLOUD_MODEL = 'gemini-2.5-flash-lite';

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
  availability: () => Promise<ModelAvailability>;
  create: (options?: {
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
      return await window.LanguageModel.availability();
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
    const session = await window.LanguageModel.create({ monitor });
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

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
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

  if (tokenCount > maxOnDeviceTokens) {
    return { path: 'cloud', reason: 'input-too-long' };
  }

  return { path: 'on-device', reason: 'model-available' };
}

// --- Firebase AI Logic execution (cloud fallback) ---

type StructuredSchema = ObjectSchema | ArraySchema;

async function runViaFirebaseAI(
  prompt: string,
  timeoutMs: number,
  schema?: StructuredSchema,
  signal?: AbortSignal
): Promise<{ text: string }> {
  const ai = getFirebaseAI();

  const limit = remoteConfig.cloudCallsPerHour;
  const count = await getCloudCallCount();
  if (count >= limit) {
    throw new Error(`Cloud rate limit reached (${limit} calls/hour). Try again later.`);
  }

  const model = getGenerativeModel(ai, {
    model: CLOUD_MODEL,
    ...(schema
      ? {
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: schema,
          },
        }
      : {}),
  });

  await incrementCloudCallCount();

  const result = await withTimeout(
    model.generateContent(prompt),
    timeoutMs,
    'AI generation'
  );

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  return {
    text: result.response.text(),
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
  const { mode, cloudConsentGiven = true, schema, signal, onProgress } = opts;
  const timeoutMs = remoteConfig.aiTimeoutMs;
  const maxOnDeviceTokens = remoteConfig.onDeviceMaxTokens;
  const tokenCount = Math.ceil(prompt.length / 4);
  const availability = await checkAvailability();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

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

  // 2. Enforce cloud consent for cloud-only mode (Section 9.2)
  if (mode === 'cloud-only' && !cloudConsentGiven) {
    throw new CloudConsentRequiredError();
  }

  if (decision.path === 'cloud' && !isOnline) {
    throw new Error('You are offline and the on-device model is unavailable.');
  }

  // 3. On-device path (with single retry before cloud fallback per Section 9.2)
  if (decision.path === 'on-device') {
    let lastError: unknown;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        onProgress?.(attempt === 0 ? 15 : 25);

        // Run via on-device Prompt API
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

    // Fallback to cloud via Firebase AI Logic (C1, C2)
    onProgress?.(50);
    const fallbackReason: PathReason =
      lastError instanceof Error && lastError.message.toLowerCase().includes('timed out')
        ? 'timeout-fallback'
        : 'model-unavailable';

    if (!hasFirebaseConfig()) {
      throw new Error(
        'On-device inference was unavailable and Firebase is not configured for cloud fallback. Add Firebase credentials to .env.'
      );
    }

    const cloudRes = await runViaFirebaseAI(
      prompt,
      timeoutMs,
      schema,
      signal
    );
    onProgress?.(100);
    const ms = Date.now() - start;
    trackStats('cloud');
    return {
      text: cloudRes.text,
      meta: { path: 'cloud', reason: fallbackReason, ms },
    };
  }

  // 4. Direct cloud path via Firebase AI Logic (C1)
  onProgress?.(30);
  if (!hasFirebaseConfig()) {
    throw new Error('Firebase configuration missing. Add Firebase credentials to .env for cloud inference.');
  }

  const cloudRes = await runViaFirebaseAI(prompt, timeoutMs, schema, signal);
  onProgress?.(100);
  const ms = Date.now() - start;
  trackStats('cloud');
  return {
    text: cloudRes.text,
    meta: { path: 'cloud', reason: decision.reason, ms },
  };
}
