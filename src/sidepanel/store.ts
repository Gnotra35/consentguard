import { create } from 'zustand';
import { trackPiiRedacted } from '../lib/stats.js';
import type {
  AnalysisResult,
  PiiFinding,
  RequestDraft,
  Settings,
  ModelAvailability,
  InferenceMode,
} from '../types/index.js';

export type TabId = 'summary' | 'shield' | 'request' | 'history';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  isAnonymous: boolean;
}

interface AppState {
  // Navigation
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;

  // Onboarding
  onboardingDone: boolean;
  setOnboardingDone: (done: boolean) => void;

  // Auth user
  user: AuthUserSummary | null;
  setUser: (user: AuthUserSummary | null) => void;

  // Network state
  isOnline: boolean;
  setIsOnline: (online: boolean) => void;

  // Current analysis
  currentAnalysis: AnalysisResult | null;
  setCurrentAnalysis: (result: AnalysisResult | null) => void;

  // PII findings for active tab
  piiFindings: PiiFinding[];
  setPiiFindings: (findings: PiiFinding[]) => void;

  // Active field being watched
  activeFieldId: string | null;
  activeFieldLabel: string;
  activeFieldText: string;
  setActiveField: (fieldId: string | null, text: string, label?: string) => void;

  // Current request draft
  currentDraft: RequestDraft | null;
  setCurrentDraft: (draft: RequestDraft | null) => void;

  // Settings
  settings: Settings;
  setSettings: (settings: Partial<Settings>) => void;

  // Model availability
  modelAvailability: ModelAvailability;
  setModelAvailability: (avail: ModelAvailability) => void;
  modelDownloadProgress: number;
  setModelDownloadProgress: (pct: number) => void;

  // Analysis stats this week (for Settings)
  statsOnDevice: number;
  statsCloud: number;
  statsPiiRedacted: number;
  syncStatsFromStorage: (stats: {
    onDevice: number;
    cloud: number;
    piiRedacted: number;
  }) => void;
  incrementPiiRedacted: (count: number) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'summary',
  setActiveTab: (tab) => set({ activeTab: tab }),

  onboardingDone: false,
  setOnboardingDone: (done) => {
    set({ onboardingDone: done });
    chrome.storage.local.set({ onboardingDone: done });
  },

  user: null,
  setUser: (user) => set({ user }),

  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  setIsOnline: (online) => set({ isOnline: online }),

  currentAnalysis: null,
  setCurrentAnalysis: (result) => set({ currentAnalysis: result }),

  piiFindings: [],
  setPiiFindings: (findings) => set({ piiFindings: findings }),

  activeFieldId: null,
  activeFieldLabel: 'Form field',
  activeFieldText: '',
  setActiveField: (fieldId, text, label = 'Form field') =>
    set({ activeFieldId: fieldId, activeFieldText: text, activeFieldLabel: label }),

  currentDraft: null,
  setCurrentDraft: (draft) => set({ currentDraft: draft }),

  settings: {
    inferenceMode: 'auto' as InferenceMode,
    cloudConsentGiven: false,
  },
  setSettings: (partial) =>
    set((state) => {
      const updated = { ...state.settings, ...partial };
      chrome.storage.local.set({ settings: updated });
      return { settings: updated };
    }),

  modelAvailability: 'unavailable',
  setModelAvailability: (avail) => set({ modelAvailability: avail }),
  modelDownloadProgress: 0,
  setModelDownloadProgress: (pct) => set({ modelDownloadProgress: pct }),

  statsOnDevice: 0,
  statsCloud: 0,
  statsPiiRedacted: 0,
  syncStatsFromStorage: (stats) =>
    set({
      statsOnDevice: stats.onDevice,
      statsCloud: stats.cloud,
      statsPiiRedacted: stats.piiRedacted,
    }),
  incrementPiiRedacted: (count) => {
    trackPiiRedacted(count);
    set((state) => ({ statsPiiRedacted: state.statsPiiRedacted + count }));
  },
}));

/** Rehydrate persisted state from chrome.storage.local on startup */
export async function hydrateStore(): Promise<void> {
  return new Promise<void>((resolve) => {
    chrome.storage.local.get(
      [
        'onboardingDone',
        'settings',
        'statsOnDevice',
        'statsCloud',
        'statsPiiRedacted',
        'pendingTab',
      ],
      (result) => {
        const patch: Partial<AppState> = {};

        if (typeof result.onboardingDone === 'boolean') {
          patch.onboardingDone = result.onboardingDone;
        }
        if (result.settings && typeof result.settings === 'object') {
          patch.settings = result.settings as Settings;
        }
        if (typeof result.statsOnDevice === 'number') {
          patch.statsOnDevice = result.statsOnDevice;
        }
        if (typeof result.statsCloud === 'number') {
          patch.statsCloud = result.statsCloud;
        }
        if (typeof result.statsPiiRedacted === 'number') {
          patch.statsPiiRedacted = result.statsPiiRedacted;
        }
        if (
          result.pendingTab === 'summary' ||
          result.pendingTab === 'shield' ||
          result.pendingTab === 'request' ||
          result.pendingTab === 'history'
        ) {
          patch.activeTab = result.pendingTab;
          chrome.storage.local.remove(['pendingTab']);
        }

        useAppStore.setState(patch);
        resolve();
      }
    );
  });
}
