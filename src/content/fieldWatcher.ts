/**
 * fieldWatcher.ts
 * Watches form fields for PII and sends debounced updates to the side panel.
 * Injects an inline badge in a closed Shadow DOM (storing ShadowRoot ref internally).
 */

import type { Message } from '../types/index.js';

const DEBOUNCE_MS = 400;
const watchedFields = new Map<
  string,
  { el: HTMLElement; timer: ReturnType<typeof setTimeout> | null }
>();
const shadowRoots = new Map<string, ShadowRoot>();
const attachedBadges = new Set<HTMLElement>();

let fieldIdCounter = 0;

function getOrAssignId(el: HTMLElement): string {
  if (!el.id) {
    el.id = `cg-field-${++fieldIdCounter}`;
  }
  return el.id;
}

function getFieldLabel(el: HTMLElement): string {
  const id = el.id;
  if (id) {
    const labelEl = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(id)}"]`);
    if (labelEl?.textContent?.trim()) return labelEl.textContent.trim();
  }
  const aria = el.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  const placeholder = (el as HTMLInputElement).placeholder?.trim();
  if (placeholder) return placeholder;
  const name = el.getAttribute('name')?.trim();
  if (name) return name;
  return 'Form field';
}

function getFieldText(el: HTMLElement): string {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return el.value;
  }
  return el.textContent ?? '';
}

function sendFieldUpdate(fieldId: string, fieldLabel: string, text: string): void {
  const msg: Message = { type: 'PII_FIELD_UPDATE', fieldId, fieldLabel, text };
  chrome.runtime.sendMessage(msg).catch(() => {});
}

function attachBadge(el: HTMLElement, fieldId: string): void {
  if (shadowRoots.has(fieldId)) return;

  const badge = document.createElement('div');
  badge.id = `cg-badge-${fieldId}`;
  badge.style.cssText = `
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2147483647;
    pointer-events: auto;
    cursor: pointer;
    display: none;
  `;

  const shadow = badge.attachShadow({ mode: 'closed' });
  shadowRoots.set(fieldId, shadow);

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .shield {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #DC2626;
      color: #FFFFFF;
      font-size: 11px;
      font-family: ui-sans-serif, system-ui, sans-serif;
      padding: 2px 7px;
      border-radius: 999px;
      font-weight: 600;
      box-shadow: 0 1px 4px rgba(0,0,0,0.25);
      user-select: none;
    }
  `;

  const pill = document.createElement('div');
  pill.className = 'shield';
  pill.title = 'Personal data detected — click to open ConsentGuard Shield';

  const svgNS = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(svgNS, 'svg');
  icon.setAttribute('width', '12');
  icon.setAttribute('height', '12');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '2.5');
  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z');
  icon.appendChild(path);

  const countSpan = document.createElement('span');
  countSpan.id = 'count';
  countSpan.textContent = '0';

  pill.appendChild(icon);
  pill.appendChild(countSpan);
  shadow.appendChild(style);
  shadow.appendChild(pill);

  badge.addEventListener('click', (e) => {
    e.stopPropagation();
    const msg: Message = { type: 'OPEN_SHIELD_TAB' };
    chrome.runtime.sendMessage(msg).catch(() => {});
  });

  const parent = el.parentElement;
  if (parent) {
    const parentStyle = getComputedStyle(parent);
    if (parentStyle.position === 'static') {
      parent.style.position = 'relative';
    }
    parent.appendChild(badge);
    attachedBadges.add(badge);
  }
}

function updateBadge(fieldId: string, count: number): void {
  const badge = document.getElementById(`cg-badge-${fieldId}`);
  const shadow = shadowRoots.get(fieldId);
  if (!badge || !shadow) return;
  const countEl = shadow.getElementById('count');
  if (countEl) countEl.textContent = String(count);
  badge.style.display = count > 0 ? 'flex' : 'none';
}

function scheduleFieldUpdate(el: HTMLElement): void {
  const fieldId = getOrAssignId(el);
  const existing = watchedFields.get(fieldId);

  if (existing?.timer) clearTimeout(existing.timer);

  const timer = setTimeout(() => {
    sendFieldUpdate(fieldId, getFieldLabel(el), getFieldText(el));
  }, DEBOUNCE_MS);

  watchedFields.set(fieldId, { el, timer });
  attachBadge(el, fieldId);
}

function attachListener(el: HTMLElement): void {
  const fieldId = getOrAssignId(el);
  if (!watchedFields.has(fieldId)) {
    watchedFields.set(fieldId, { el, timer: null });
    el.addEventListener('input', () => scheduleFieldUpdate(el));
    el.addEventListener('focus', () => {
      if (getFieldText(el).trim().length > 0) {
        scheduleFieldUpdate(el);
      }
    });
    el.addEventListener('blur', () => scheduleFieldUpdate(el));
  }
}

function scanFields(): void {
  const selector =
    'input[type=text], input[type=email], input[type=tel], input[type=search], input:not([type]), textarea, [contenteditable="true"]';
  const fields = document.querySelectorAll<HTMLElement>(selector);
  fields.forEach((el) => {
    if ((el as HTMLInputElement).type === 'password') return;
    attachListener(el);
  });
}

function cleanup(): void {
  watchedFields.forEach(({ timer }) => {
    if (timer) clearTimeout(timer);
  });
  watchedFields.clear();
  shadowRoots.clear();
  attachedBadges.forEach((b) => b.remove());
  attachedBadges.clear();
}

export function startFieldWatcher(): void {
  if (!document.body) return;
  scanFields();

  const observer = new MutationObserver(() => scanFields());
  observer.observe(document.body, { childList: true, subtree: true });

  chrome.runtime.onMessage.addListener((message: Message) => {
    if (message.type === 'PII_FIELD_COUNT') {
      updateBadge(message.fieldId, message.count);
    }
  });

  window.addEventListener('beforeunload', cleanup);
  window.addEventListener('pagehide', cleanup);
}
