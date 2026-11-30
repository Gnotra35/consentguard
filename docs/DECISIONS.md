# Decisions & Deviations Log

This file records every deviation from the brief and every SDK API verified from official documentation.

## SDK APIs Verified From Official Documentation

| API | Source | Decision |
|-----|--------|----------|
| `getAI(app, { backend: new GoogleAIBackend() })` | Firebase AI Logic Web SDK docs | Used to initialize Gemini Developer API backend in `src/lib/firebase.ts` |
| `getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })` | Firebase AI Logic hybrid inference Web docs | Used in `src/lib/ai.ts` with `InferenceMode.PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, and `ONLY_IN_CLOUD` |
| `Schema.object`, `Schema.array`, `Schema.string`, `Schema.boolean` | Firebase AI Logic structured output Web docs | Passed to `inCloudParams.generationConfig.responseSchema` (with prompt-guided JSON + `jsonRepair` for on-device) |
| `result.response.inferenceSource` | Firebase AI Logic hybrid inference Web docs | Checked (`InferenceSource.ON_DEVICE` = `'on_device'` vs `'in_cloud'`) to derive `meta.path` honestly |
| `onDeviceParams.createOptions` | Firebase AI Logic hybrid inference Web docs | Use the same English text input and output for availability and inference. Prefer on-device attempts local inference before allowing a cloud request. |
| `LanguageModel.availability()`, `LanguageModel.create({ initialPrompts, monitor })` | Chrome Built-in AI Prompt API docs | Primary check and model download API; falls back to legacy `window.ai.languageModel` |
| `initializeAppCheck(app, { provider: new CustomProvider(...), isTokenAutoRefreshEnabled: true })` | Firebase App Check Web debug token docs | `CustomProvider` avoids external reCAPTCHA `<script>` tags forbidden by MV3 CSP; global `self.FIREBASE_APPCHECK_DEBUG_TOKEN` set when `VITE_APPCHECK_DEBUG_TOKEN` is present |
| `firebase/auth/web-extension` + `chrome.identity.getAuthToken` + `signInWithCredential` | Firebase Auth in Chrome Extensions MV3 docs | Uses the extension-specific Auth entry point so MV3 CSP is preserved |
| `fetchAndActivate(remoteConfig)`, `getValue(remoteConfig, key)` | Firebase Remote Config Web docs | Non-blocking startup fetch with mandatory in-code defaults |

## Deviations & Implementation Decisions

### D1: Single-pass prompt for short policies and cloud-only analysis
**Brief:** Map each chunk through `policyExtractPrompt`, merge in code, then call `policyMergePrompt`.
**Actual:** Policies that exceed the on-device token budget use map-reduce when chunking is enabled. Short policies and cloud-only analyses use `policySinglePassPrompt` in one inference call.
**Reason:** Cloud-only mode can send the full policy to Firebase AI Logic and avoid the latency of serial extraction and merge requests.

### D2: Optional `oauth2` manifest block injected at build time
**Brief:** Declare `oauth2` block in `manifest.json` if using `chrome.identity`.
**Actual:** `vite.config.ts` injects `manifest.oauth2` only when `VITE_GOOGLE_OAUTH_CLIENT_ID` is populated in `.env`.
**Reason:** Chrome rejects loading an unpacked extension if `oauth2.client_id` is empty or a placeholder string. Omitting it when unset lets developers load and test the extension immediately with Anonymous Auth fallback.

### D3: `host_permissions` kept empty
**Brief:** "Keep host_permissions empty if possible. Firebase network calls come from the extension page."
**Actual:** Removed `host_permissions` from `manifest.json`; `content_security_policy.extension_pages` permits `connect-src` to Firebase endpoints, and `scripting.executeScript` uses `activeTab` on user action.
**Reason:** Minimal permissions posture (Constraint C7).

### D4: Dual Chrome Prompt API support (`LanguageModel` + `window.ai.languageModel`)
**Brief:** References Chrome Built-in AI Prompt API.
**Actual:** Prefers the current global `window.LanguageModel` API (Chrome 138+) and falls back to `window.ai.languageModel` for older origin-trial builds; `pii-contextual` uses local Prompt API directly so it can never reach the cloud.
**Reason:** Ensures compatibility across Chrome versions while strictly enforcing C8.

### D5: Cloud fallback model `gemini-3.5-flash-lite`
**Brief:** Mentions cloud Gemini via Firebase AI Logic without naming the model string.
**Actual:** Configured `inCloudParams.model` as `'gemini-3.5-flash-lite'`, the [Firebase AI Logic replacement](https://firebase.google.com/docs/ai-logic/models) for `gemini-2.5-flash-lite`, which returned 404 for the demo project.
**Reason:** Matches current documented default for web hybrid fallback on the free Gemini Developer API tier.

### D6: No `uuid` dependency
**Brief:** Do not add libraries beyond the listed stack without a written reason.
**Actual:** Uses timestamp + random alphanumeric IDs in `src/lib/analyze.ts`.
**Reason:** Avoids extra dependency overhead.

## Constraints Verification Checklist (C1–C12)

- [x] **C1:** `firebase/ai` imported and called at runtime (`src/lib/firebase.ts`, `src/lib/ai.ts`)
- [x] **C2:** Hybrid inference via `InferenceMode.PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `ONLY_IN_CLOUD` (`src/lib/ai.ts`)
- [x] **C3:** App Check initialized first with debug token support (`src/lib/firebase.ts`)
- [x] **C4:** Uses Auth (`firebase/auth/web-extension`), Firestore (`src/lib/db.ts`), Remote Config (`src/lib/remoteConfig.ts`), and AI Logic
- [x] **C5:** `LICENSE` (Apache-2.0) present at repository root
- [x] **C6:** No custom backend server — Firebase only
- [x] **C7:** MV3 manifest with strict CSP, no remote scripts, minimal permissions
- [x] **C8:** PII Shield (`pii-contextual`) is local-only; Request Writer sends only company + type
- [x] **C9:** Firestore stores derived analysis summaries and placeholder-only request templates — never raw page text or PII
- [x] **C10:** Model output rendered as plain text only (no `dangerouslySetInnerHTML`); untrusted page text wrapped in data delimiters
- [x] **C11:** Free tier Gemini Developer API only; English UI
- [x] **C12:** Non-legal-advice disclaimer shown on `RequestScreen` and `SettingsScreen`
