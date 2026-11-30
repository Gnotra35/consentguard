/**
 * Service worker: message relay, side panel launch, and icon badge state.
 * No AI calls, no sensitive data stored here.
 */

import { OPEN_WEB_PAGE_MESSAGE, resolveActiveTab } from '../lib/activeTab.js';
import type { BadgeState, Message, MessageResponse } from '../types/index.js';

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => {});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) {
    chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
  }
});

function applyIconBadge(state: BadgeState, tabId?: number): void {
  const target = tabId !== undefined ? { tabId } : {};

  switch (state.kind) {
    case 'default':
      chrome.action.setBadgeText({ ...target, text: '' });
      break;
    case 'policy':
      chrome.action.setBadgeText({ ...target, text: '!' });
      chrome.action.setBadgeBackgroundColor({ ...target, color: '#4F46E5' });
      break;
    case 'pii':
      chrome.action.setBadgeText({
        ...target,
        text: state.count > 0 ? (state.count > 99 ? '99+' : String(state.count)) : '',
      });
      chrome.action.setBadgeBackgroundColor({ ...target, color: '#DC2626' });
      break;
    case 'downloading':
      chrome.action.setBadgeText({ ...target, text: '...' });
      chrome.action.setBadgeBackgroundColor({ ...target, color: '#0284C7' });
      break;
  }
}

chrome.runtime.onMessage.addListener(
  (message: Message, sender, sendResponse: (r: MessageResponse) => void) => {
    if (message.type === 'GET_ACTIVE_TAB') {
      resolveActiveTab().then(
        (tab) => {
          sendResponse(tab ? { ok: true, data: tab } : { ok: false, error: OPEN_WEB_PAGE_MESSAGE });
        },
        () => sendResponse({ ok: false, error: OPEN_WEB_PAGE_MESSAGE })
      );
      return true;
    }

    if (message.type === 'OPEN_SHIELD_TAB') {
      const tabId = sender.tab?.id;
      if (tabId !== undefined) {
        chrome.sidePanel.open({ tabId }).catch(() => {});
      }
      chrome.storage.local.set({ pendingTab: 'shield' });
      sendResponse({ ok: true, data: { opened: true } });
      return false;
    }

    if (message.type === 'SET_BADGE') {
      applyIconBadge(message.state, sender.tab?.id);
      sendResponse({ ok: true, data: { updated: true } });
      return false;
    }

    return false;
  }
);

chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
  }
});
