/**
 * lib/stats.ts
 * Tracks on-device vs cloud inference counts and redacted PII items.
 * Persisted in chrome.storage.local for the Settings screen.
 */

export function trackStats(path: 'on-device' | 'cloud'): void {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  chrome.storage.local.get(['statsOnDevice', 'statsCloud'], (res) => {
    const onDevice = (res.statsOnDevice as number | undefined) ?? 0;
    const cloud = (res.statsCloud as number | undefined) ?? 0;

    if (path === 'on-device') {
      chrome.storage.local.set({ statsOnDevice: onDevice + 1 });
    } else {
      chrome.storage.local.set({ statsCloud: cloud + 1 });
    }
  });
}

export function getStats(): Promise<{
  onDevice: number;
  cloud: number;
  piiRedacted: number;
}> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return Promise.resolve({ onDevice: 0, cloud: 0, piiRedacted: 0 });
  }
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['statsOnDevice', 'statsCloud', 'statsPiiRedacted'],
      (res) => {
        resolve({
          onDevice: (res.statsOnDevice as number | undefined) ?? 0,
          cloud: (res.statsCloud as number | undefined) ?? 0,
          piiRedacted: (res.statsPiiRedacted as number | undefined) ?? 0,
        });
      }
    );
  });
}

export function trackPiiRedacted(count: number): void {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  chrome.storage.local.get(['statsPiiRedacted'], (res) => {
    const current = (res.statsPiiRedacted as number | undefined) ?? 0;
    chrome.storage.local.set({ statsPiiRedacted: current + count });
  });
}
