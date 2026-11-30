/**
 * lib/db.ts
 * Firestore helpers for history sync.
 * Keeps this device's history separate from optional Firestore sync.
 * Never stores raw page text or PII (C9).
 */

import {
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  writeBatch,
  query,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { getFirestoreDb, getCurrentUser } from './firebase.js';
import type { AnalysisResult, RequestDraft } from '../types/index.js';

const LOCAL_ANALYSES_KEY = 'localAnalyses';
const LOCAL_REQUESTS_KEY = 'localRequests';
export const HISTORY_STORAGE_KEYS = [LOCAL_ANALYSES_KEY, LOCAL_REQUESTS_KEY] as const;

// --- Analysis helpers ---

export async function saveAnalysis(result: AnalysisResult): Promise<void> {
  await saveToLocal(LOCAL_ANALYSES_KEY, result);
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const ref = doc(db, 'users', user.uid, 'analyses', result.id);
    // Store derived results only (C9): no raw text
    void setDoc(ref, {
      url: result.url,
      domain: result.domain,
      createdAt: Timestamp.fromMillis(result.createdAt),
      riskScore: result.risk.score,
      riskLevel: result.risk.level,
      summary: result.facts.summary,
      flags: result.facts.redFlags,
      path: result.meta.path,
      reason: result.meta.reason,
    }).catch(() => {});
  }
}

export async function listAnalyses(): Promise<AnalysisResult[]> {
  const local = await getFromLocal<AnalysisResult>(LOCAL_ANALYSES_KEY);
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const q = query(
      collection(db, 'users', user.uid, 'analyses'),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q).catch(() => null);
    const cloud = (snap?.docs ?? []).map((d) => {
      const data = d.data();
      return {
        id: d.id,
        url: data.url as string,
        domain: data.domain as string,
        createdAt: (data.createdAt as Timestamp).toMillis(),
        facts: {
          summary: (data.summary as string[]) ?? [],
          dataCollected: [],
          sharedWith: [],
          retention: 'unspecified',
          userRights: [],
          deletionPossible: null,
          sellsData: null,
          sensitiveData: null,
          crossBorder: null,
          grievanceContact: null,
          redFlags: (data.flags as string[]) ?? [],
        },
        risk: {
          score: data.riskScore as number,
          level: data.riskLevel as 'Low' | 'Medium' | 'High',
          signals: [],
        },
        meta: {
          path: data.path as 'on-device' | 'cloud',
          reason: data.reason as AnalysisResult['meta']['reason'],
          ms: 0,
        },
      } satisfies AnalysisResult;
    });
    return mergeHistory(local, cloud);
  }
  return local;
}

export async function deleteAnalysis(id: string): Promise<void> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    await deleteDoc(doc(db, 'users', user.uid, 'analyses', id));
  }
  await deleteFromLocal(LOCAL_ANALYSES_KEY, id);
}

// --- Request helpers ---

export async function saveRequest(draft: RequestDraft): Promise<void> {
  await saveToLocal(LOCAL_REQUESTS_KEY, draft);
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const ref = doc(db, 'users', user.uid, 'requests', draft.id);
    // Template only (with placeholders), never personal data (C9)
    void setDoc(ref, {
      domain: draft.domain,
      type: draft.type,
      template: draft.template,
      createdAt: Timestamp.fromMillis(draft.createdAt),
      path: draft.meta.path,
    }).catch(() => {});
  }
}

export async function listRequests(): Promise<RequestDraft[]> {
  const local = await getFromLocal<RequestDraft>(LOCAL_REQUESTS_KEY);
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const q = query(
      collection(db, 'users', user.uid, 'requests'),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q).catch(() => null);
    const cloud = (snap?.docs ?? []).map((d) => {
      const data = d.data();
      return {
        id: d.id,
        domain: data.domain as string,
        type: data.type as RequestDraft['type'],
        template: data.template as string,
        createdAt: (data.createdAt as Timestamp).toMillis(),
        meta: { path: data.path as 'on-device' | 'cloud', reason: 'model-available', ms: 0 },
      } satisfies RequestDraft;
    });
    return mergeHistory(local, cloud);
  }
  return local;
}

export async function importLocalHistory(analyses: AnalysisResult[], requests: RequestDraft[]): Promise<void> {
  await updateLocalHistory(async () => {
    const [oldAnalyses, oldRequests] = await Promise.all([
      getFromLocal<AnalysisResult>(LOCAL_ANALYSES_KEY),
      getFromLocal<RequestDraft>(LOCAL_REQUESTS_KEY),
    ]);
    await writeLocalHistory({
      [LOCAL_ANALYSES_KEY]: mergeHistory(oldAnalyses, analyses),
      [LOCAL_REQUESTS_KEY]: mergeHistory(oldRequests, requests),
    });
  });
}

export async function deleteAll(): Promise<void> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    for (const kind of ['analyses', 'requests']) {
      const docs = collection(db, 'users', user.uid, kind);
      while (true) {
        const page = await getDocs(query(docs, limit(400)));
        if (page.empty) break;
        const batch = writeBatch(db);
        page.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        if (page.size < 400) break;
      }
    }
  }

  // Also clear local storage
  await updateLocalHistory(() => writeLocalHistory({
    [LOCAL_ANALYSES_KEY]: [],
    [LOCAL_REQUESTS_KEY]: [],
  }));
}

// --- Local storage helpers ---

let localUpdates = Promise.resolve();

async function updateLocalHistory(update: () => Promise<void>): Promise<void> {
  if (navigator.locks) {
    await navigator.locks.request('consentguard-history', update);
    return;
  }

  const next = localUpdates.then(update);
  localUpdates = next.catch(() => {});
  return next;
}

function mergeHistory<T extends { id: string; createdAt: number }>(preferred: T[], other: T[]): T[] {
  const byId = new Map(other.map((item) => [item.id, item]));
  for (const item of preferred) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
}

function saveToLocal<T extends { id: string; createdAt: number }>(key: string, item: T): Promise<void> {
  return updateLocalHistory(async () => {
    const existing = await getFromLocal<T>(key);
    await writeLocalHistory({ [key]: mergeHistory([item], existing) });
  });
}

function getFromLocal<T>(key: string): Promise<T[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get([key], (res) => {
      resolve((res[key] as T[]) ?? []);
    });
  });
}

function writeLocalHistory(items: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(items, () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message ?? 'Could not save history on this device.'));
      else resolve();
    });
  });
}

function deleteFromLocal(key: string, id: string): Promise<void> {
  return updateLocalHistory(async () => {
    const existing = await getFromLocal<{ id: string }>(key);
    await writeLocalHistory({ [key]: existing.filter((item) => item.id !== id) });
  });
}

