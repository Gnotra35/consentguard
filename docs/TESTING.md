# Manual Testing Guide

## Setup

1. Build: `npm run build`
2. Load unpacked from `dist/` in Chrome
3. Open `chrome://extensions` → note your Extension ID
4. Ensure Chrome 128+ with Gemini Nano (check `chrome://on-device-internals`)

---

## Demo Pages

| Page | Purpose |
|------|---------|
| `demo/policy-short.html` | Short policy (~400 words) – should analyze on-device |
| `demo/policy-long.html` | Long policy (~6,000 words) – triggers chunking / cloud fallback |
| `demo/form.html` | Signup form with fake PII fields – tests PII Shield |

Open each with `file://` or serve locally: `npx serve demo/`

---

## Test Script

### Phase 1 – Basic Functionality

**T1.1 On-device analysis (policy-short.html)**
1. Open `demo/policy-short.html` in Chrome
2. Click the ConsentGuard icon to open the side panel
3. Click "Analyze this page"
4. Expected: Analysis completes, Hybrid badge shows **On-device** (green dot)
5. Verify: Risk score displayed, summary bullets shown, accordions expand

**T1.2 Forced cloud mode (policy-long.html)**
1. Go to Settings → Inference mode → Cloud only → enable Cloud consent
2. Open `demo/policy-long.html`
3. Click "Analyze this page"
4. Expected: Hybrid badge shows **Cloud**, notice says "sent to Google Gemini through Firebase"

**T1.3 PII Shield (form.html)**
1. Open `demo/form.html`
2. Click on the "Phone Number" field, type `+91 98765 43210`
3. Open ConsentGuard → Shield tab
4. Expected: Phone finding appears, masked as `****3210`
5. Click "Redact" – the field value should be replaced with block characters
6. Network tab: verify no AI or Firestore requests were made

**T1.4 PAN detection**
1. On `demo/form.html`, click PAN field, type `ABCDE1234F`
2. Expected: PAN finding in Shield, masked as `AB***4F` (approximately)

**T1.5 Aadhaar detection (Verhoeff checksum)**
1. Type an invalid 12-digit number like `123456789012` → should NOT detect (checksum fails)
2. Type a Verhoeff-valid Aadhaar → should detect

**T1.6 Rights request**
1. Go to Request tab
2. Select "Erase", company "example.com"
3. Enter your name and identifier
4. Click "Generate request"
5. Expected: Draft appears with [NAME]/[IDENTIFIER]/[DATE] replaced. Model prompt (check dev logs) contains no personal data.

**T1.7 History**
1. Analyze a policy while signed out
2. Go to History tab → analysis should appear in local storage
3. Sign in with Google
4. Re-analyze → should save to Firestore
5. Verify another Google account cannot read it (check Firestore rules)

---

## Security Checks

- [ ] No `dangerouslySetInnerHTML` in any component (search codebase)
- [ ] No remote scripts loaded (check Network tab)
- [ ] CSP header present (`content_security_policy` in manifest)
- [ ] `.env` not committed to git
- [ ] Firestore rules: only authenticated user can read their own data

---

## Offline Mode

1. Chrome DevTools → Network → Offline
2. Open side panel → verify "You are offline" message shown
3. On-device analysis should still work
4. Cloud calls should show appropriate error

---

## Device Matrix

| Device | Chrome version | Nano available | Expected |
|--------|---------------|----------------|----------|
| Desktop (supported) | 128+ | Yes | On-device path works |
| Desktop (unsupported) | <128 | No | Cloud fallback, notice shown |
| Test with mocked availability | Any | Mocked | Routing unit tests cover this |

---

## Known Issues

1. `window.ai.languageModel` availability depends on Chrome flags and model download status
2. App Check debug token must be registered in Firebase Console
3. Google sign-in requires the extension's OAuth client ID to be configured

