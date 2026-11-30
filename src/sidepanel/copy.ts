import type { AiMeta, PathReason } from '../types/index.js';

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
  noticeOnDevice: 'The analysis ran in your browser.',
  noticeCloud: 'Google Gemini processed text for this task through Firebase.',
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
    'Allow cloud processing? Text needed for this task will be sent to Google Gemini through Firebase. You can change this in Settings.',
} as const;

export type CopyKey = keyof typeof copy;

const inferenceReasons: Record<PathReason, string> = {
  'model-available': 'model available',
  'input-too-long': 'input too long for on-device',
  'model-unavailable': 'Gemini Nano unavailable',
  'on-device-error': 'Gemini Nano could not process this text',
  'timeout-fallback': 'on-device analysis timed out',
  offline: 'offline',
  'user-setting': 'your setting',
  'local-only-task': 'sensitive data stays local',
};

export function inferenceReason(meta: AiMeta): string {
  if (meta.reason === 'user-setting') {
    return meta.path === 'cloud' ? 'Cloud only selected' : 'On-device only selected';
  }
  return inferenceReasons[meta.reason] ?? meta.reason;
}

