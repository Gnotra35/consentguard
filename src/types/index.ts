// All shared types for ConsentGuard – single source of truth

export type InferencePath = 'on-device' | 'cloud';

export type PathReason =
  | 'model-available'
  | 'input-too-long'
  | 'model-unavailable'
  | 'on-device-error'
  | 'timeout-fallback'
  | 'offline'
  | 'user-setting'
  | 'local-only-task';

export interface AiMeta {
  path: InferencePath;
  reason: PathReason;
  ms: number;
}

export interface PolicyFacts {
  summary: string[]; // max 5
  dataCollected: string[];
  sharedWith: string[];
  retention: string; // or 'unspecified'
  userRights: string[];
  deletionPossible: boolean | null;
  sellsData: boolean | null;
  sensitiveData: boolean | null;
  crossBorder: boolean | null;
  grievanceContact: string | null;
  redFlags: string[];
}

export interface RiskSignal {
  label: string;
  points: number;
}

export interface RiskResult {
  score: number;
  level: 'Low' | 'Medium' | 'High';
  signals: RiskSignal[];
}

export interface AnalysisResult {
  id: string;
  url: string;
  domain: string;
  createdAt: number;
  facts: PolicyFacts;
  risk: RiskResult;
  meta: AiMeta;
  truncated?: boolean;
}

export type PiiType =
  | 'email'
  | 'phone-in'
  | 'aadhaar'
  | 'pan'
  | 'card'
  | 'ifsc'
  | 'dob'
  | 'name'
  | 'address'
  | 'other';

export interface PiiFinding {
  type: PiiType;
  value: string;
  masked: string;
  start: number;
  end: number;
  source: 'regex' | 'model';
}

export type RequestType =
  | 'access'
  | 'correct'
  | 'erase'
  | 'withdraw-consent'
  | 'grievance';

export interface RequestDraft {
  id: string;
  domain: string;
  type: RequestType;
  template: string; // contains [NAME] [IDENTIFIER] [DATE] placeholders only
  meta: AiMeta;
  createdAt: number;
}

export type InferenceMode =
  | 'auto'
  | 'prefer-on-device'
  | 'cloud-only'
  | 'on-device-only';

export interface Settings {
  inferenceMode: InferenceMode;
  cloudConsentGiven: boolean;
}

export type BadgeState =
  | { kind: 'default' }
  | { kind: 'policy' }
  | { kind: 'pii'; count: number }
  | { kind: 'downloading' };

export interface ActiveBrowserTab {
  tabId: number;
  url: string;
  title: string;
}

// Message protocol types
export type Message =
  | { type: 'GET_PAGE_TEXT' }
  | { type: 'PII_FIELD_UPDATE'; fieldId: string; fieldLabel?: string; text: string }
  | { type: 'PII_FIELD_COUNT'; fieldId: string; count: number }
  | { type: 'APPLY_REDACTION'; fieldId: string; newText: string }
  | { type: 'GET_ACTIVE_TAB' }
  | { type: 'OPEN_SHIELD_TAB' }
  | { type: 'SWITCH_TAB'; tab: 'summary' | 'shield' | 'request' | 'history' }
  | { type: 'SET_BADGE'; state: BadgeState };

export type MessageResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type AnalysisStep =
  | 'idle'
  | 'reading'
  | 'analyzing'
  | 'combining'
  | 'done'
  | 'error';

export type ModelAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable';
