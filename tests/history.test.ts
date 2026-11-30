import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteAll, importLocalHistory, listAnalyses, saveAnalysis } from '../src/lib/db.js';
import { parseHistoryFile } from '../src/lib/historyTransfer.js';
import type { AnalysisResult } from '../src/types/index.js';

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  getDocs: vi.fn(),
  setDoc: vi.fn(),
}));

vi.mock('../src/lib/firebase.js', () => ({
  getCurrentUser: mocks.currentUser,
  getFirestoreDb: () => ({}),
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  setDoc: mocks.setDoc,
  getDocs: mocks.getDocs,
  deleteDoc: vi.fn(),
  writeBatch: vi.fn(),
  query: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  Timestamp: { fromMillis: (value: number) => value },
}));

function analysis(id: string, createdAt: number, path: 'on-device' | 'cloud'): AnalysisResult {
  return {
    id, createdAt, url: 'https://example.com/privacy', domain: 'example.com',
    facts: {
      summary: ['Example summary'], dataCollected: [], sharedWith: [], retention: 'unspecified',
      userRights: [], deletionPossible: null, sellsData: null, sensitiveData: null,
      crossBorder: null, grievanceContact: null, redFlags: [],
    },
    risk: { level: 'Low', score: 0, signals: [] },
    meta: { path, reason: 'user-setting', ms: 50 },
  };
}

describe('analysis history', () => {
  beforeEach(async () => {
    mocks.currentUser.mockReset().mockReturnValue(null);
    mocks.getDocs.mockReset();
    mocks.setDoc.mockReset().mockResolvedValue(undefined);
    await deleteAll();
  });

  it('retains concurrent on-device and cloud scans', async () => {
    const local = analysis('local', 1, 'on-device');
    const cloud = analysis('cloud', 2, 'cloud');
    await Promise.all([saveAnalysis(local), saveAnalysis(cloud)]);
    expect(await listAnalyses()).toEqual([cloud, local]);
  });

  it('combines synced entries with local history and keeps history if syncing fails', async () => {
    const local = analysis('local', 1, 'on-device');
    await saveAnalysis(local);
    mocks.currentUser.mockReturnValue({ uid: 'account' });
    mocks.getDocs.mockResolvedValueOnce({
      docs: [{
        id: 'remote',
        data: () => ({
          url: local.url, domain: local.domain, createdAt: { toMillis: () => 2 },
          riskScore: 10, riskLevel: 'Low', path: 'cloud', reason: 'user-setting',
        }),
      }],
    });
    expect((await listAnalyses()).map((entry) => entry.id)).toEqual(['remote', 'local']);

    const newer = analysis('newer', 3, 'cloud');
    mocks.setDoc.mockRejectedValueOnce(new Error('Sync unavailable'));
    mocks.getDocs.mockRejectedValueOnce(new Error('Network unavailable'));
    await saveAnalysis(newer);
    expect(await listAnalyses()).toEqual([newer, local]);
  });

  it('merges an exported history file without duplicating entries', async () => {
    const older = analysis('old-install', 1, 'on-device');
    const current = analysis('new-install', 2, 'cloud');
    await saveAnalysis(current);
    const imported = parseHistoryFile(JSON.stringify({
      version: 1, analyses: [older, current], requests: [],
    }));
    await importLocalHistory(imported.analyses, imported.requests);
    expect(await listAnalyses()).toEqual([current, older]);
    expect(() => parseHistoryFile('{"version":1,"analyses":[{}],"requests":[]}')).toThrow();
  });
});
