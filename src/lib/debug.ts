/**
 * lib/debug.ts
 * Small debug logger that is off by default (Section 0 rule 4).
 */

let debugEnabled = false;

export function setDebugLogging(enabled: boolean): void {
  debugEnabled = enabled;
}

export function debugLog(...args: unknown[]): void {
  if (!debugEnabled) return;
  // eslint-disable-next-line no-console
  console.debug('[ConsentGuard]', ...args);
}

