/**
 * lib/messaging.ts
 * Type-safe wrappers for extension messaging + scripting fallback.
 */

import { extractPolicyText } from '../content/extractPolicyText.js';
import type { ActiveBrowserTab, BadgeState, Message, MessageResponse } from '../types/index.js';

export function sendToWorker<T>(message: Message): Promise<MessageResponse<T>> {
  return chrome.runtime.sendMessage(message);
}

export function sendToTab<T>(tabId: number, message: Message): Promise<MessageResponse<T>> {
  return chrome.tabs.sendMessage(tabId, message);
}

export async function getActiveTab(): Promise<ActiveBrowserTab | null> {
  const resp = await sendToWorker<ActiveBrowserTab>({
    type: 'GET_ACTIVE_TAB',
  });
  if (!resp?.ok) return null;
  return resp.data;
}

export async function getPageText(tabId: number): Promise<{
  url: string;
  title: string;
  text: string;
  truncated: boolean;
} | null> {
  try {
    const resp = await sendToTab<{
      url: string;
      title: string;
      text: string;
      truncated: boolean;
    }>(tabId, { type: 'GET_PAGE_TEXT' });
    if (resp?.ok) return resp.data;
  } catch {
    // Content script may not be injected yet (e.g., already-open tab)
  }

  // Fallback: execute extraction directly via scripting permission
  try {
    const injected = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractPolicyText,
    });
    return injected[0]?.result ?? null;
  } catch (error) {
    if (error instanceof Error && /extension manifest must request permission|cannot access contents of (?:the )?url/i.test(error.message)) {
      throw new Error(
        'Chrome blocked page access. Click the ConsentGuard icon in the Chrome toolbar while this page is open, then try Analyze again.',
        { cause: error }
      );
    }
    throw error;
  }
}

export async function applyRedaction(
  tabId: number,
  fieldId: string,
  newText: string
): Promise<boolean> {
  const resp = await sendToTab<{ applied: boolean }>(tabId, {
    type: 'APPLY_REDACTION',
    fieldId,
    newText,
  });
  return Boolean(resp?.ok && resp.data.applied);
}

export async function notifyFieldCount(
  tabId: number,
  fieldId: string,
  count: number
): Promise<void> {
  await chrome.tabs
    .sendMessage(tabId, { type: 'PII_FIELD_COUNT', fieldId, count } satisfies Message)
    .catch(() => {});
}

export async function updateExtensionBadge(state: BadgeState): Promise<void> {
  await chrome.runtime
    .sendMessage({ type: 'SET_BADGE', state } satisfies Message)
    .catch(() => {});
}
