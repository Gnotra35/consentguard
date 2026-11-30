# Architecture

## Overview

ConsentGuard is a Chrome Manifest V3 extension with a React side panel. All AI inference runs in the side panel (window context), never in the service worker.

```
Web page ──(content script)──▶ Service Worker (relay only)
   ▲                                  │
   │  chrome.runtime.sendMessage       │ chrome.tabs.sendMessage
   │                                  ▼
   └────────────────── Side Panel (React) ◀──▶ Firebase
                              │
                              ▼
                        lib/ai.ts (hybrid routing)
                         │                │
              window.ai.languageModel    firebase/ai
              (Chrome Prompt API)        (Gemini Developer API)
              On-device Gemini Nano      Cloud Gemini Flash
```

## Contexts

| Context | Runs in | Responsibilities |
|---------|---------|-----------------|
| Content Script | Web page (isolated world) | Extract policy text, watch form fields, inject PII badge (Shadow DOM) |
| Service Worker | Extension background | Message relay, tab management, extension icon badge, open side panel |
| Side Panel | Extension page (window) | Full React app, all AI calls, Firebase SDK, UI rendering |

## Message Protocol

All messages are typed in `src/types/index.ts` as a discriminated union.

| Message | From → To | Payload | Response |
|---------|-----------|---------|----------|
| `GET_PAGE_TEXT` | Panel → Content | none | `{ url, title, text, truncated }` |
| `PII_FIELD_UPDATE` | Content → Panel | `{ fieldId, text }` | none |
| `PII_FIELD_COUNT` | Panel → Content | `{ fieldId, count }` | none |
| `APPLY_REDACTION` | Panel → Content | `{ fieldId, newText }` | `{ applied }` |
| `GET_ACTIVE_TAB` | Panel → Worker | none | `{ url, title, tabId }` |

## Hybrid AI Routing

The routing decision function in `src/lib/ai.ts` (`decideRoute`) is a pure function:

```
Input:  mode (auto|prefer-on-device|cloud-only|on-device-only)
        taskKind (policy-extract|pii-contextual|request-draft)
        tokenCount (estimated)
        availability (available|downloadable|downloading|unavailable)

Output: { path: 'on-device'|'cloud', reason: PathReason }
```

| Task | Allowed paths | Rule |
|------|---------------|------|
| `policy-extract` | on-device → cloud fallback | On-device preferred; falls back on unavailable, timeout, or oversize input |
| `pii-contextual` | on-device ONLY | Never calls cloud (C8) |
| `request-draft` | on-device → cloud fallback | Same as policy-extract |

## Firebase Usage

| Product | Purpose |
|---------|---------|
| Firebase AI Logic (`firebase/ai`) | Cloud Gemini inference (fallback path) |
| Firebase App Check | Token verification for all Firebase calls |
| Firebase Auth | Optional Google sign-in; anonymous fallback |
| Cloud Firestore | History sync – derived results only (no raw text, no PII) |
| Remote Config | Runtime configuration of routing thresholds |

## Data Flow

### W1 – Policy Analysis
1. Panel requests page text from content script
2. Text hashed and checked against 24h local cache
3. Tokens estimated, routing decided
4. Use one prompt for short policies and cloud-only analysis
5. For policies that exceed the on-device budget, extract facts from each chunk, merge in code, then call `policyMergePrompt` for the summary
6. `computeRisk` applied deterministically to facts
7. Result cached in `chrome.storage.local`
8. Saved to Firestore (if signed in) – derived fields only

### W2 – PII Shield
1. Field watcher captures text on input (debounced 400ms)
2. `detectPii` runs synchronously (regex + checksum)
3. UI shows masked findings
4. Optional: on-device model contextual pass (never cloud)
5. User triggers redaction → APPLY_REDACTION → content script updates field

### W3 – Rights Request
1. User provides company name and request type
2. Prompt sent with ONLY company + type (no personal data)
3. Model returns template with [NAME], [IDENTIFIER], [DATE] placeholders
4. Personal data substituted locally in the UI

## Firestore Security Rules

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

## Remote Config Parameters

| Key | Default | Purpose |
|-----|---------|---------|
| `ON_DEVICE_MAX_TOKENS` | 3000 | Token threshold for on-device path |
| `ENABLE_CHUNKING` | true | Enable map-reduce for policies that exceed the on-device budget |
| `AI_TIMEOUT_MS` | 20000 | On-device timeout before cloud fallback |
| `RISK_WEIGHTS_JSON` | see risk.ts | Risk scoring weights |
| `CLOUD_CALLS_PER_HOUR` | 20 | Client-side rate limit |
| `ENABLE_HINDI_OUTPUT` | false | Stretch: Hindi output |

