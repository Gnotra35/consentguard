# ConsentGuard

> Understand it. Protect it. Claim it.

**Private AI that explains privacy policies, hides your personal data, and writes your DPDP rights requests — on your device.**

ConsentGuard is a Chrome Manifest V3 side-panel extension built for the **#BuildHybridAI 2026 hackathon**. It uses **Firebase AI Logic hybrid inference** — running Gemini Nano on-device in Chrome when available, falling back to cloud Gemini for long documents.

## Run the demo

Use desktop Chrome and Node.js 20 or later. The extension loads without a Firebase account. Local policy analysis requires Gemini Nano to be ready in Chrome, and PII Shield's pattern-based checks work even while the model is unavailable. For model prerequisites, see [Chrome's Prompt API setup guide](https://developer.chrome.com/docs/ai/prompt-api).

### 1. Build and load ConsentGuard

```bash
git clone https://github.com/Gnotra35/consentguard.git
cd consentguard
npm ci
npm run build
```

1. Go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the generated `dist` folder inside the repository.
3. Click the ConsentGuard icon to open the side panel. Complete or skip the welcome flow. If the panel offers a Gemini Nano download, finish that setup before testing policy analysis.

Use **Reload** on the ConsentGuard card after rebuilding. [Chrome's unpacked extension guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)

### 2. Serve the included demo pages

In a terminal opened at the repository root, run the following and keep it running during the demo.

```bash
npm exec -- vite demo --host localhost --port 3000 --strictPort
```

If port 3000 is busy, use another port in the command and in the demo URLs.

| Demo | Steps |
|---|---|
| [Short privacy policy](http://localhost:3000/policy-short.html) | In ConsentGuard Settings, select **On-device only**. With the demo page active, open **Summary** and click **Analyze this page**. Look for the risk score, **Why this score**, and the **On-device** badge. |
| [PII Shield demo form](http://localhost:3000/form.html) | Open **Shield**, click a form field, and enter a sample email such as `demo@example.com`. Select **Redact** on the finding. You can also paste sample text directly into Shield. |
| Rights request draft | Open **Request**, select **Access**, and enter a fictional company and sample contact details. Click **Generate request**, then use **Save** to keep the template. |
| [Long privacy policy](http://localhost:3000/policy-long.html) | To show cloud processing, complete the optional Firebase setup below, select **Cloud only**, and enable **Allow cloud processing**. Analyze the demo policy and look for the **Cloud** badge. |

If **Summary** asks you to open a web page first, switch from `chrome://extensions` to one of the demo tabs. If Gemini Nano is unavailable, you can still use the Shield demo.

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
  inCloudParams: { model: 'gemini-3.5-flash-lite' },
  onDeviceParams: {
    createOptions: {
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    },
  },
});
const result = await model.generateContent(prompt);
// Check result.response.inferenceSource ('on_device' | 'in_cloud')
```

Hybrid routing:
1. Check on-device availability via Chrome's Prompt API (`LanguageModel.availability()`, with legacy `window.ai.languageModel` fallback)
2. If `available` and within `ON_DEVICE_MAX_TOKENS`, run on-device; badge shows **On-device**
3. If the local model is unavailable or cannot process the input, use cloud Gemini via Firebase AI Logic only when cloud processing is allowed. **Prefer on-device** tries Nano before falling back, including when the token estimator predicts a large input.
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

## Optional Firebase setup

Cloud inference and optional account sync use your own Firebase project. Copy `.env.example` to `.env` and fill in your values.
```bash
cp .env.example .env
```

In PowerShell, you can use `Copy-Item .env.example .env`.

**Firebase project setup:**
1. Go to [Firebase Console](https://console.firebase.google.com) → New project
2. Add a Web app → copy the config values into `.env`
3. Enable **Firebase AI Logic** (Gemini Developer API) in the console
4. Set `VITE_APPCHECK_DEBUG_TOKEN=true` for local testing, then register the generated debug token using the steps below.
5. Enable **Authentication** → Google provider + Anonymous provider. For the Chrome extension OAuth client, create a client ID in [Google Cloud Console](https://console.cloud.google.com) (Application type: Chrome Extension, Extension ID from `chrome://extensions`). Set `VITE_GOOGLE_OAUTH_CLIENT_ID`.
6. Enable **Firestore** in production mode and publish the rules from `docs/ARCHITECTURE.md`
7. Set up **Remote Config** with the parameters from `docs/ARCHITECTURE.md` (or rely on in-code defaults)

Run `npm run build`, then reload ConsentGuard from `chrome://extensions`. Keep `.env` and App Check debug tokens local. [Firebase App Check debug setup](https://firebase.google.com/docs/app-check/web/debug-provider)

### Move history between unpacked installs

Each unpacked extension ID has its own Chrome storage. On the older ConsentGuard entry, open **History → Export history**. Then open **History → Import history** in the current entry and choose the exported file. Re-importing the same file merges entries by ID. Keep the export private if it contains sites you analyzed.

For Google sign-in, use the extension ID of the copy you actually run, such as the private demo. Enable the Google provider in Firebase Authentication and create a **Chrome Extension** OAuth client in the same Google Cloud project with that ID. Put the client ID in `VITE_GOOGLE_OAUTH_CLIENT_ID`, then rebuild and reload the extension.

---

## Judge Test Steps (App Check Debug Token)

1. Set `VITE_APPCHECK_DEBUG_TOKEN=true` in your local `.env`, then build and load the extension.
2. Open the ConsentGuard side panel. Right-click inside it, select **Inspect**, and open the **Console**. Find the `Firebase App Check debug token` message. If needed, keep DevTools open and reload the side panel to log the token again.
3. In Firebase Console, open **App Check → Apps**. Find the Web app matching `VITE_FIREBASE_APP_ID`, open its menu, select **Manage debug tokens**, and register the token from the console. Keep the token private.
4. Reopen the panel and retry the analysis. If Firebase is still throttling a previous failed token exchange, wait for the retry time shown in the console.

---

## Privacy

- PII Shield **never** leaves your device
- Cloud analysis sends the policy text needed for the task to Gemini through Firebase when cloud processing is allowed.
- No raw page text or PII is stored in Firestore
- No analytics, no ads, no third-party trackers

See [`docs/PRIVACY.md`](docs/PRIVACY.md) for the full privacy policy.

---

## Limitations

- On-device analysis requires a compatible version of desktop Chrome and the Gemini Nano model installed.
- Cloud fallback requires internet and your consent
- Rights requests are informational only — not legal advice
- English only in this release

## Roadmap

- Hindi output (Remote Config flag `ENABLE_HINDI_OUTPUT`)
- Multi-policy comparison
- Browser history scan

## License

Apache-2.0 — see [LICENSE](LICENSE)

