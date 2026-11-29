/**
 * lib/db.ts
 * Firestore helpers for history sync.
 * Falls back to chrome.storage.local when signed out.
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

// --- Analysis helpers ---

export async function saveAnalysis(result: AnalysisResult): Promise<void> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const ref = doc(db, 'users', user.uid, 'analyses', result.id);
    // Store derived results only (C9): no raw text
    await setDoc(ref, {
      url: result.url,
      domain: result.domain,
      createdAt: Timestamp.fromMillis(result.createdAt),
      riskScore: result.risk.score,
      riskLevel: result.risk.level,
      summary: result.facts.summary,
      flags: result.facts.redFlags,
      path: result.meta.path,
      reason: result.meta.reason,
    });
  } else {
    await saveToLocal(LOCAL_ANALYSES_KEY, result);
  }
}

export async function listAnalyses(): Promise<AnalysisResult[]> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const q = query(
      collection(db, 'users', user.uid, 'analyses'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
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
          reason: data.reason as 'model-available',
          ms: 0,
        },
      } satisfies AnalysisResult;
    });
  } else {
    return getFromLocal<AnalysisResult>(LOCAL_ANALYSES_KEY);
  }
}

export async function deleteAnalysis(id: string): Promise<void> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    await deleteDoc(doc(db, 'users', user.uid, 'analyses', id));
  } else {
    await deleteFromLocal(LOCAL_ANALYSES_KEY, id);
  }
}

// --- Request helpers ---

export async function saveRequest(draft: RequestDraft): Promise<void> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const ref = doc(db, 'users', user.uid, 'requests', draft.id);
    // Template only (with placeholders), never personal data (C9)
    await setDoc(ref, {
      domain: draft.domain,
      type: draft.type,
      template: draft.template,
      createdAt: Timestamp.fromMillis(draft.createdAt),
      path: draft.meta.path,
    });
  } else {
    await saveToLocal(LOCAL_REQUESTS_KEY, draft);
  }
}

export async function listRequests(): Promise<RequestDraft[]> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const q = query(
      collection(db, 'users', user.uid, 'requests'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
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
  } else {
    return getFromLocal<RequestDraft>(LOCAL_REQUESTS_KEY);
  }
}

export async function deleteAll(): Promise<void> {
  const user = getCurrentUser();
  if (user) {
    const db = getFirestoreDb();
    const batch = writeBatch(db);

    const [analyses, requests] = await Promise.all([
      getDocs(collection(db, 'users', user.uid, 'analyses')),
      getDocs(collection(db, 'users', user.uid, 'requests')),
    ]);

    analyses.docs.forEach((d) => batch.delete(d.ref));
    requests.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }

  // Also clear local storage
  await new Promise<void>((resolve) => {
    chrome.storage.local.remove([LOCAL_ANALYSES_KEY, LOCAL_REQUESTS_KEY], resolve);
  });
}

// --- Local storage helpers ---

function saveToLocal<T extends { id: string }>(key: string, item: T): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get([key], (res) => {
      const existing = (res[key] as T[]) ?? [];
      const updated = [item, ...existing.filter((i) => i.id !== item.id)].slice(0, 50);
      chrome.storage.local.set({ [key]: updated }, resolve);
    });
  });
}

function getFromLocal<T>(key: string): Promise<T[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get([key], (res) => {
      resolve((res[key] as T[]) ?? []);
    });
  });
}

function deleteFromLocal(key: string, id: string): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get([key], (res) => {
      const existing = (res[key] as Array<{ id: string }>) ?? [];
      const updated = existing.filter((i) => i.id !== id);
      chrome.storage.local.set({ [key]: updated }, resolve);
    });
  });
}

