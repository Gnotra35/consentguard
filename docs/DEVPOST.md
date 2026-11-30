# Devpost Submission

## Project Name
ConsentGuard

## 200-Character Pitch
Private AI that reads privacy policies, shields your PII, and writes DPDP rights requests — running on your device with Gemini Nano and falling back to cloud only when needed.

## Built With Tags
- chrome-extension
- firebase
- firebase-ai-logic
- gemini-nano
- react
- typescript
- tailwindcss
- firestore
- firebase-app-check
- web-ai
- hybrid-ai
- privacy
- india

---

## Full Description

### The Problem
Every day, millions of people click "Accept" on privacy policies they never read. These documents are designed to be unreadable — hundreds of pages of legal jargon that obscure what data is collected, who gets it, and how long it's kept. At the same time, forms across the web silently harvest Aadhaar numbers, PANs, phone numbers, and financial data with no warning. And when users want to exercise their rights under India's new DPDP Act, they have no idea where to start.

### The Solution: ConsentGuard
ConsentGuard is a Chrome side-panel extension that acts as your privacy copilot. It does three things:

**1. Policy Summarizer**
Navigate to any privacy policy page and hit Analyze. ConsentGuard reads the policy, extracts structured facts (what's collected, who it's shared with, retention period, your rights), and computes a deterministic risk score from 0–100 based on configurable signals. You see a plain-language summary in seconds.

**2. PII Shield** 
As you type into forms, ConsentGuard quietly watches for personal identifiers — Indian phone numbers, Aadhaar (Verhoeff checksum validated), PAN, credit card numbers (Luhn validated), IFSC codes, email addresses, and dates of birth. Found something sensitive? Redact it in one click. This feature is 100% on-device: no network calls, ever.

**3. Rights Request Writer**
Under India's DPDP Act, 2023, you have rights to access, correct, erase, or withdraw consent for your data. ConsentGuard drafts a formal request to the company's Data Protection Officer. Only the company name and request type go to the AI model — your personal details are substituted locally from placeholders.

### How Firebase AI Logic Powers It
The core of ConsentGuard is hybrid inference using Firebase AI Logic. The routing logic in `src/lib/ai.ts` tries on-device Gemini Nano first via the Chrome Prompt API (`window.ai.languageModel`), and falls back to cloud Gemini Flash via Firebase AI Logic when the model is unavailable, times out, or the input is too long for the device.

Every result shows a **Hybrid Badge**: a green dot for "On-device – nothing left your browser" or a blue cloud icon for "Cloud – page text sent to Gemini through Firebase." The user always knows exactly what happened.

### Firebase Product Usage
- **Firebase AI Logic**: Hybrid inference (on-device preferred, cloud fallback)
- **Firebase App Check**: Protects all Firebase API calls (debug token for hackathon submission)
- **Firebase Auth**: Optional Google sign-in with `chrome.identity`; anonymous auth fallback
- **Cloud Firestore**: Syncs analysis history (derived results only — no raw text, no PII)
- **Remote Config**: Runtime control of routing thresholds, risk weights, and feature flags

### Design Principles
1. Privacy-first: PII Shield and personal data in requests never touch the network
2. Transparent: Every AI response shows where it was processed and why
3. DPDP-aware: Built specifically for India's regulatory context
4. Accessible: WCAG AA contrast, keyboard-only navigation, aria labels

---

## Demo Video Script (3 minutes)

**0:00–0:15 – Hook**
"Privacy policies are designed to be unread. ConsentGuard changes that — with AI that runs on your device."

**0:15–0:45 – Policy Summarizer**
Open `demo/policy-short.html`. Click Analyze. Watch the step progress. Show the risk meter (High, 72/100). Open the red flags accordion. Point to the Hybrid badge: "Analyzed on your device. Nothing left your browser."

**0:45–1:15 – Long policy + Cloud fallback**
Open `demo/policy-long.html`. Go to Settings, enable Cloud only. Analyze. Show the Cloud badge. "This policy was too long for on-device. The page text was sent to Gemini through Firebase — and ConsentGuard told you."

**1:15–1:45 – PII Shield**
Open `demo/form.html`. Click into the Phone field. Type `+91 98765 43210`. Switch to Shield tab. Show the masked finding. Click Redact. Show the field replaced with blocks. Open Network tab: "Zero network calls. Everything stayed on your device."

**1:45–2:15 – Rights Request Writer**
Switch to Request tab. Select Erase. Company: megacorp.example.com. Enter a test name and identifier. Click Generate. Show the draft with placeholders replaced. "The model only saw the company name and request type. Your personal details were substituted after the AI finished."

**2:15–2:45 – History & Settings**
Show History tab with saved analysis. Show Settings with on-device percentage bar. Switch to On-device only mode. "Full control over where your data goes."

**2:45–3:00 – Close**
"ConsentGuard: Understand it. Protect it. Claim it. Built with Firebase AI Logic for the #BuildHybridAI hackathon."

