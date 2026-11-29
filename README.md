# ConsentGuard

> Understand it. Protect it. Claim it.

**Private AI that explains privacy policies, hides your personal data, and writes your DPDP rights requests — on your device.**

ConsentGuard is a Chrome Manifest V3 side-panel extension built for the **#BuildHybridAI 2026 hackathon**. It uses **Firebase AI Logic hybrid inference** — running Gemini Nano on-device in Chrome when available, falling back to cloud Gemini for long documents.

---

## Screenshots

| Summary (High risk, On-device) | Cloud fallback | PII Shield |
|---|---|---|
| *(placeholder)* | *(placeholder)* | *(placeholder)* |

| Redacted result | Request draft | Architecture |
|---|---|---|
| *(placeholder)* | *(placeholder)* | *(placeholder)* |

---

## Features

- 🔍 **Policy Summarizer** — plain-language summary, structured facts, deterministic risk score (0–100)
- 🛡️ **PII Shield** — detects phone, Aadhaar, PAN, card, email and more in form fields; redacts in one click. 100% on-device.
- ✍️ **Rights Request Writer** — DPDP Act 2023 (India) requests with local placeholder substitution; your name never leaves your device
- 🔄 **Hybrid Badge** — every result shows *On-device* or *Cloud* with the reason
- 📋 **History** — optional Google sign-in; Firestore sync of derived results only

---

## How Firebase AI Logic is used

The core AI call lives in **`src/lib/ai.ts`** (with initialization in **`src/lib/firebase.ts`**). It imports and calls the Firebase AI Logic SDK at runtime using hybrid inference:

```ts
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from 'firebase/ai';

const ai = getAI(app, { backend: new GoogleAIBackend() });
const model = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_ON_DEVICE,
  inCloudParams: { model: 'gemini-2.5-flash-lite' },
  onDeviceParams: { promptOptions: { responseConstraint: schema } },
});
const result = await model.generateContent(prompt);
// Check result.response.inferenceSource ('ON_DEVICE' | 'IN_CLOUD')
```

Hybrid routing:
1. Check on-device availability via Chrome's Prompt API (`LanguageModel.availability()`, with legacy `window.ai.languageModel` fallback)
2. If `available` and within `ON_DEVICE_MAX_TOKENS`, run on-device; badge shows **On-device**
3. If unavailable, timeout, or input too large → fall back to cloud Gemini via Firebase AI Logic; badge shows **Cloud**
4. PII Shield is **always on-device only** — no network calls, ever.

---

## Architecture

![ConsentGuard Architecture](docs/architecture.svg)

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for details.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Extension | Chrome MV3, `@crxjs/vite-plugin` |
| Language | TypeScript (strict) |
| UI | React 18 + Tailwind CSS |
| AI | Firebase AI Logic (`firebase/ai`) |
| Backend | Firebase Auth, Firestore, Remote Config, App Check |
| State | Zustand + TanStack Query |
| Tests | Vitest + Testing Library |

---

## Setup & Install

### Prerequisites
- Node.js 20+
- Chrome 128+ (desktop) with Gemini Nano enabled
- A Firebase project (see below)

### 1. Clone & install
```bash
git clone https://github.com/YOUR_USERNAME/consentguard
cd consentguard
npm install
```

### 2. Configure Firebase
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```

**Firebase project setup:**
1. Go to [Firebase Console](https://console.firebase.google.com) → New project
2. Add a Web app → copy the config values into `.env`
3. Enable **Firebase AI Logic** (Gemini Developer API) in the console
4. Enable **App Check** → register the web app → create a **debug token** → paste it as `VITE_APPCHECK_DEBUG_TOKEN`
5. Enable **Authentication** → Google provider + Anonymous provider. For the Chrome extension OAuth client, create a client ID in [Google Cloud Console](https://console.cloud.google.com) (Application type: Chrome Extension, Extension ID from `chrome://extensions`). Set `VITE_GOOGLE_OAUTH_CLIENT_ID`.
6. Enable **Firestore** in production mode and publish the rules from `docs/ARCHITECTURE.md`
7. Set up **Remote Config** with the parameters from `docs/ARCHITECTURE.md` (or rely on in-code defaults)

### 3. Enable Gemini Nano in Chrome
1. Open `chrome://flags` → enable `#optimization-guide-on-device-model`
2. Open `chrome://on-device-internals` → check model status
3. Follow the [Chrome Built-in AI docs](https://developer.chrome.com/docs/ai/built-in) for the latest flags

### 4. Build & load
```bash
npm run build
```
Then in Chrome: **Extensions → Load unpacked → select `dist/`**

---

## Judge Test Steps (App Check Debug Token)

1. Set `VITE_APPCHECK_DEBUG_TOKEN` to the token registered in Firebase Console
2. Build and load the extension
3. Open DevTools console → verify no App Check errors
4. Open the ConsentGuard side panel → Analyze a privacy policy page

---

## Privacy

- PII Shield **never** leaves your device
- Policy text is sent to cloud **only** as a fallback for long documents, with your explicit consent
- No raw page text or PII is stored in Firestore
- No analytics, no ads, no third-party trackers

See [`docs/PRIVACY.md`](docs/PRIVACY.md) for the full privacy policy.

---

## Limitations

- Gemini Nano on-device requires Chrome 128+ with the model downloaded
- Cloud fallback requires internet and your consent
- Rights requests are informational only — not legal advice
- English only in this release

## Roadmap

- Hindi output (Remote Config flag `ENABLE_HINDI_OUTPUT`)
- Multi-policy comparison
- Browser history scan

## License

Apache-2.0 — see [LICENSE](LICENSE)

