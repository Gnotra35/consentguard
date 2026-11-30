import type { ActiveBrowserTab } from '../types/index.js';

export const OPEN_WEB_PAGE_MESSAGE = 'Open a web page first, then press Analyze.';

const RESTRICTED_URL = /^(chrome:\/\/|chrome-extension:\/\/|edge:\/\/|about:)/i;

export async function resolveActiveTab(): Promise<ActiveBrowserTab | null> {
  const [queriedTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let tab: chrome.tabs.Tab | undefined = queriedTab;

  if (!tab) {
    const focusedWindow = await chrome.windows.getLastFocused({ populate: true });
    tab = focusedWindow.tabs?.find((candidate) => candidate.active);
  }

  if (tab?.id === undefined || tab.id < 0 || !tab.url || RESTRICTED_URL.test(tab.url)) {
    return null;
  }

  return { tabId: tab.id, url: tab.url, title: tab.title ?? '' };
}
