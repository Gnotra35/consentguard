/**
 * lib/analyze.ts
 * Orchestrates the full analysis pipeline (W1) and request generation (W3).
 * Map-reduce chunking, JSON repair retry, deterministic risk scoring, caching.
 */

import { CloudConsentRequiredError, runTask } from './ai.js';
import { chunkText, estimateTokens } from './chunk.js';
import {
  policyExtractPrompt,
  policySinglePassPrompt,
  policyMergePrompt,
  jsonRepairPrompt,
  requestDraftPrompt,
  policyExtractSchema,
  policyFullSchema,
} from './prompts.js';
import { parseJson } from './jsonRepair.js';
import { computeRisk } from './risk.js';
import { remoteConfig } from './remoteConfig.js';
import { saveAnalysis } from './db.js';
import { FirebaseAppCheckError } from './firebase.js';
import type {
  AnalysisResult,
  InferenceMode,
  PolicyFacts,
  RequestDraft,
  RequestType,
  AiMeta,
} from '../types/index.js';

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function emptyFacts(): PolicyFacts {
  return {
    summary: [],
    dataCollected: [],
    sharedWith: [],
    retention: 'unspecified',
    userRights: [],
    deletionPossible: null,
    sellsData: null,
    sensitiveData: null,
    crossBorder: null,
    grievanceContact: null,
    redFlags: [],
  };
}

/** Normalize partial facts from model output to safe PolicyFacts */
function normalizeFacts(raw: Partial<PolicyFacts>): PolicyFacts {
  return {
    summary: Array.isArray(raw.summary) ? raw.summary.slice(0, 5) : [],
    dataCollected: Array.isArray(raw.dataCollected) ? raw.dataCollected : [],
    sharedWith: Array.isArray(raw.sharedWith) ? raw.sharedWith : [],
    retention: typeof raw.retention === 'string' && raw.retention.trim() ? raw.retention : 'unspecified',
    userRights: Array.isArray(raw.userRights) ? raw.userRights : [],
    deletionPossible: typeof raw.deletionPossible === 'boolean' ? raw.deletionPossible : null,
    sellsData: typeof raw.sellsData === 'boolean' ? raw.sellsData : null,
    sensitiveData: typeof raw.sensitiveData === 'boolean' ? raw.sensitiveData : null,
    crossBorder: typeof raw.crossBorder === 'boolean' ? raw.crossBorder : null,
    grievanceContact: typeof raw.grievanceContact === 'string' ? raw.grievanceContact : null,
    redFlags: Array.isArray(raw.redFlags) ? raw.redFlags : [],
  };
}

/** Merges an array of partial PolicyFacts in code (union arrays, OR booleans) */
export function mergeFacts(factsArray: Partial<PolicyFacts>[]): Partial<PolicyFacts> {
  const merged: Partial<PolicyFacts> = {
    dataCollected: [],
    sharedWith: [],
    userRights: [],
    redFlags: [],
    summary: [],
    retention: 'unspecified',
    deletionPossible: null,
    sellsData: null,
    sensitiveData: null,
    crossBorder: null,
    grievanceContact: null,
  };

  const addUnique = (target: string[], source?: string[]) => {
    if (!Array.isArray(source)) return;
    for (const item of source) {
      if (typeof item === 'string' && item.trim() && !target.includes(item)) {
        target.push(item);
      }
    }
  };

  const orBool = (a: boolean | null | undefined, b: boolean | null | undefined) =>
    a === true || b === true ? true : a === false || b === false ? false : null;

  for (const facts of factsArray) {
    addUnique(merged.dataCollected!, facts.dataCollected);
    addUnique(merged.sharedWith!, facts.sharedWith);
    addUnique(merged.userRights!, facts.userRights);
    addUnique(merged.redFlags!, facts.redFlags);

    merged.deletionPossible = orBool(merged.deletionPossible, facts.deletionPossible);
    merged.sellsData = orBool(merged.sellsData, facts.sellsData);
    merged.sensitiveData = orBool(merged.sensitiveData, facts.sensitiveData);
    merged.crossBorder = orBool(merged.crossBorder, facts.crossBorder);

    if (
      typeof facts.retention === 'string' &&
      facts.retention.trim() &&
      facts.retention !== 'unspecified'
    ) {
      merged.retention = facts.retention;
    }

    if (typeof facts.grievanceContact === 'string' && facts.grievanceContact.trim() && !merged.grievanceContact) {
      merged.grievanceContact = facts.grievanceContact;
    }
  }

  return merged;
}

/** Parses JSON or retries once with a repair prompt (Section 9.4) */
async function parseWithRepair<T>(
  rawText: string,
  runPolicyTask: (prompt: string) => ReturnType<typeof runTask>
): Promise<T | null> {
  const direct = parseJson<T>(rawText);
  if (direct !== null) return direct;

  try {
    const repaired = await runPolicyTask(jsonRepairPrompt(rawText));
    return parseJson<T>(repaired.text);
  } catch (error) {
    if (error instanceof FirebaseAppCheckError || error instanceof CloudConsentRequiredError) throw error;
    return null;
  }
}

export interface AnalyzeOptions {
  mode: InferenceMode;
  cloudConsentGiven?: boolean;
  bypassCache?: boolean;
  onStep?: (step: number) => void;
}

export async function analyzePolicy(
  pageText: string,
  url: string,
  optsOrMode: AnalyzeOptions | InferenceMode,
  legacyOnStep?: (step: number) => void
): Promise<AnalysisResult> {
  const opts: AnalyzeOptions =
    typeof optsOrMode === 'string'
      ? { mode: optsOrMode, onStep: legacyOnStep }
      : optsOrMode;

  const { mode, cloudConsentGiven = false, bypassCache = false, onStep } = opts;

  onStep?.(0); // Reading page

  const cacheKey = `analysis_v2_${mode}_${cloudConsentGiven}_${url}_${hashText(pageText)}`;
  if (!bypassCache) {
    const cached = await getCached<AnalysisResult>(cacheKey);
    if (cached && (mode !== 'prefer-on-device' || cached.meta.path === 'on-device')) {
      await saveAnalysis(cached);
      return cached;
    }
  }

  const singlePassPrompt = policySinglePassPrompt(pageText);
  const enableChunking = remoteConfig.enableChunking;
  const onDeviceMaxTokens = remoteConfig.onDeviceMaxTokens;

  onStep?.(1); // Analyzing

  let finalFacts: PolicyFacts = emptyFacts();
  let primaryMeta: AiMeta = { path: 'on-device', reason: 'model-available', ms: 0 };
  let cloudMeta: AiMeta | undefined;
  let wasTruncated = false;
  let effectiveMode = mode;

  const runPolicyTask = async (prompt: string, schema?: Parameters<typeof runTask>[2]['schema']) => {
    const result = await runTask('policy-extract', prompt, {
      mode: effectiveMode,
      cloudConsentGiven,
      schema,
    });
    if (result.meta.path === 'cloud') {
      cloudMeta ??= result.meta;
      effectiveMode = 'cloud-only';
    }
    return result;
  };

  const needsOnDeviceChunks =
    mode !== 'cloud-only' && enableChunking && estimateTokens(singlePassPrompt) > onDeviceMaxTokens;

  if (needsOnDeviceChunks) {
    const promptOverhead = estimateTokens(policyExtractPrompt(''));
    const { chunks, truncated } = chunkText(pageText, Math.max(1, onDeviceMaxTokens - promptOverhead));
    wasTruncated = truncated;
    const chunkResults: Partial<PolicyFacts>[] = [];

    for (const chunk of chunks) {
      const res = await runPolicyTask(policyExtractPrompt(chunk), policyExtractSchema);
      const parsed = await parseWithRepair<Partial<PolicyFacts>>(res.text, runPolicyTask);
      if (parsed) chunkResults.push(parsed);
    }

    onStep?.(2); // Combining

    const merged = mergeFacts(chunkResults);
    const mergeRes = await runPolicyTask(policyMergePrompt(chunkResults), policyFullSchema);

    const parsedMerge = await parseWithRepair<PolicyFacts>(
      mergeRes.text,
      runPolicyTask
    );

    if (parsedMerge) {
      finalFacts = normalizeFacts({ ...merged, ...parsedMerge });
    } else if (chunkResults.length > 0) {
      finalFacts = normalizeFacts(merged);
    } else {
      throw new Error('Could not parse structured privacy facts from the model response.');
    }

    primaryMeta = mergeRes.meta;
  } else {
    // The cloud can summarize the page in one request.
    const extractResult = await runPolicyTask(singlePassPrompt, policyFullSchema);

    const parsed = await parseWithRepair<PolicyFacts>(
      extractResult.text,
      runPolicyTask
    );
    if (!parsed) {
      throw new Error('Model returned an unreadable response. Please try again.');
    }

    finalFacts = normalizeFacts(parsed);
    primaryMeta = extractResult.meta;
  }

  const risk = computeRisk(finalFacts);
  const domain = (() => {
    try {
      return new URL(url).hostname || url;
    } catch {
      return url || 'pasted-policy';
    }
  })();

  const result: AnalysisResult = {
    id: generateId(),
    url,
    domain,
    createdAt: Date.now(),
    facts: finalFacts,
    risk,
    meta: cloudMeta ?? primaryMeta,
    truncated: wasTruncated,
  };

  await setCached(cacheKey, result);
  await saveAnalysis(result);

  return result;
}

export async function generateRequestDraft(
  company: string,
  type: RequestType,
  mode: InferenceMode,
  cloudConsentGiven = false
): Promise<RequestDraft> {
  // Send ONLY company and type to the model (C8)
  const prompt = requestDraftPrompt(company, type);
  const { text, meta } = await runTask('request-draft', prompt, {
    mode,
    cloudConsentGiven,
  });

  const template = text.trim();

  return {
    id: generateId(),
    domain: company,
    type,
    template,
    meta,
    createdAt: Date.now(),
  };
}

// --- Cache helpers ---

function hashText(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  }
  return Math.abs(h).toString(16);
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

function getCached<T>(key: string): Promise<T | null> {
  return new Promise((resolve) => {
    chrome.storage.local.get([`cache_${key}`], (res) => {
      const entry = res[`cache_${key}`] as CacheEntry<T> | undefined;
      if (!entry || Date.now() > entry.expiresAt) {
        resolve(null);
      } else {
        resolve(entry.value);
      }
    });
  });
}

function setCached<T>(key: string, value: T, ttlMs = 24 * 60 * 60 * 1000): Promise<void> {
  return new Promise((resolve) => {
    const entry: CacheEntry<T> = { value, expiresAt: Date.now() + ttlMs };
    chrome.storage.local.set({ [`cache_${key}`]: entry }, resolve);
  });
}

/** Clears all analysis cache entries from chrome.storage.local */
export function clearAnalysisCache(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (all) => {
      const cacheKeys = Object.keys(all).filter(
        (k) => k.startsWith('cache_') || k === 'analysisCache'
      );
      if (cacheKeys.length === 0) {
        resolve();
        return;
      }
      chrome.storage.local.remove(cacheKeys, resolve);
    });
  });
}
