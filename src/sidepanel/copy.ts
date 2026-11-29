/**
 * Copy strings for ConsentGuard UI.
 * Keep all user-facing strings here for easy localization.
 */

export const copy = {
  analyzeCta: 'Analyze this page',
  step1: 'Reading the page',
  step2: 'Analyzing on your device',
  step2cloud: 'Analyzing in the cloud',
  step3: 'Combining results',
  badgeOnDevice: 'On-device',
  badgeCloud: 'Cloud',
  noticeOnDevice: 'Analyzed on your device. Nothing left your browser.',
  noticeCloud:
    'This page is long, so the cloud was used. The page text was sent to Google Gemini through Firebase.',
  notPolicy: 'This does not look like a privacy policy.',
  shieldPrivacy: 'This text never leaves your device.',
  shieldNoModel: 'Smart detection is off on this device. Pattern checks still work.',
  requestDisclaimer: 'Informational only. This is not legal advice.',
  copied: 'Copied to clipboard',
  saved: 'Saved',
  genericError: 'Something went wrong. Try again.',
  modelMissing: 'On-device AI is not ready on this device yet.',
  offline: 'You are offline. On-device analysis is still available.',
  cloudConsent:
    "Allow sending long pages to the cloud? Your page text will be processed by Google's Gemini. You can change this anytime in Settings.",
} as const;

export type CopyKey = keyof typeof copy;

