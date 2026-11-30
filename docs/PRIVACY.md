# Privacy Policy – ConsentGuard

*Last updated: 28 November 2026*

ConsentGuard is a Chrome browser extension that helps you understand privacy policies, protect your personal data in forms, and exercise your rights under India's Digital Personal Data Protection Act, 2023.

---

## 1. What ConsentGuard Does and Does Not Collect

**ConsentGuard does not:**
- Track your browsing history
- Collect analytics or telemetry about your usage
- Display advertisements
- Share data with any third party for commercial purposes

**ConsentGuard may store:**
- Analysis results (derived facts, risk scores, summaries) in Firestore if you sign in
- Settings and cache in your browser's local storage

---

## 2. On-Device Processing

The following data **never leaves your device**:
- Policy text analyzed on-device (when Gemini Nano is available)
- Form field text watched by PII Shield
- Personal identifiers (name, email, phone, Aadhaar, PAN, card numbers) detected and redacted by PII Shield
- Personal details you enter in the Request screen (substituted locally before any network call)

PII Shield is designed so your personal data never reaches any server or AI model.

---

## 3. Cloud Fallback

When a privacy policy is too long for on-device processing, or when your Gemini Nano model is unavailable, ConsentGuard may fall back to cloud Gemini.

- **What is sent:** The policy page text only (not your personal data)
- **Who processes it:** Google's Gemini model via Firebase AI Logic
- **Your control:** You can disable cloud fallback in Settings → Inference mode → "On-device only". Cloud-only mode requires explicit consent.

ConsentGuard always shows you which path was used (the Hybrid badge).

---

## 4. Account Data

If you sign in with Google:
- Your Google email address and display name are stored in Firestore to associate your history
- You can sign out and delete all data at any time from Settings

Signing in is optional. All core features (Summary, Shield, Request) work without an account.

---

## 5. Stored Data

| Data | Where stored | What |
|------|-------------|------|
| Analysis history | chrome.storage.local, with Firestore sync for results saved while signed in | URL, domain, summary and policy facts, risk score, inference path |
| Request templates | chrome.storage.local, with Firestore sync for templates saved while signed in | Template with placeholders only |
| Analysis cache | chrome.storage.local | Same as history, 24-hour TTL |
| Settings | chrome.storage.local | Inference mode, cloud consent |
| AI call rate limit | chrome.storage.local | Cloud call count per hour |

**What is never stored:** Raw page text, form field content, PII values, your personal identifiers.

Exporting history saves a JSON file on your device. Importing that file adds its entries to the current extension's local history.

---

## 6. Permissions Explained

| Permission | Why |
|-----------|-----|
| `sidePanel` | To show the ConsentGuard UI in the Chrome side panel |
| `activeTab` | To extract policy text on demand from a page where you invoke ConsentGuard |
| `tabs` | To read the active tab's URL and title as you switch tabs or navigate, and recognize browser settings pages |
| `scripting` | To inject the content script that extracts policy text and watches form fields |
| `http://localhost/*` | To let Analyze read the local HTTP demo after reloading the extension, including when the demo tab is already open |
| `storage` | To save settings, cache, and local history in chrome.storage.local |
| `identity` | To sign in with Google via chrome.identity (optional) |

---

## 7. No Analytics, Ads, or Trackers

ConsentGuard contains no analytics SDKs, advertising SDKs, or third-party trackers. Firebase is used only for the features described above (AI Logic, Auth, Firestore, Remote Config).

---

## 8. How to Delete Your Data

Go to **Settings → Data → Delete all history** to remove all stored analyses and requests from both Firestore and local storage.

To remove local settings and cache: **Settings → Data → Clear local cache**

To remove your account data: sign out in Settings. Your Firestore data remains until you use "Delete all history".

---

## 9. Contact

For privacy questions or data deletion requests, open a GitHub issue at the ConsentGuard repository.

This privacy policy applies to ConsentGuard version 0.1.0 and later.

