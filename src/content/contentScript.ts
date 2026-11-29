/**
 * Content script entry point.
 * Runs field watcher for PII Shield; extracts policy text on demand.
 */

import { startFieldWatcher } from './fieldWatcher.js';
import type { Message } from '../types/index.js';

startFieldWatcher();

// Detect if page looks like a privacy policy to set subtle '!' extension badge
function checkPolicyHint(): void {
  const url = window.location.href.toLowerCase();
  const title = document.title.toLowerCase();
  const h1 = document.querySelector('h1')?.textContent?.toLowerCase() ?? '';
  if (
    url.includes('privacy') ||
    title.includes('privacy policy') ||
    h1.includes('privacy policy')
  ) {
    const msg: Message = { type: 'SET_BADGE', state: { kind: 'policy' } };
    chrome.runtime.sendMessage(msg).catch(() => {});
  }
}

checkPolicyHint();

function applyElementValue(el: HTMLElement, newText: string): boolean {
  if (el instanceof HTMLInputElement) {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )?.set;
    if (setter) setter.call(el, newText);
    else el.value = newText;
  } else if (el instanceof HTMLTextAreaElement) {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      'value'
    )?.set;
    if (setter) setter.call(el, newText);
    else el.value = newText;
  } else if (el.isContentEditable) {
    el.textContent = newText;
  } else {
    return false;
  }

  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  if (message.type === 'GET_PAGE_TEXT') {
    import('./extractPolicyText.js')
      .then(({ extractPolicyText }) => {
        const result = extractPolicyText();
        sendResponse({ ok: true, data: result });
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to extract page text',
        });
      });
    return true;
  }

  if (message.type === 'APPLY_REDACTION') {
    const el = document.getElementById(message.fieldId);
    if (el && applyElementValue(el, message.newText)) {
      sendResponse({ ok: true, data: { applied: true } });
    } else {
      sendResponse({ ok: false, error: 'Field not found or not editable' });
    }
    return false;
  }

  return false;
});
