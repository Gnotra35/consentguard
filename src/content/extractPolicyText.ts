/**
 * Extracts the main readable text from the current page.
 * Removes nav, header, footer, scripts, styles, and hidden elements.
 * Returns plain text capped at 200,000 characters.
 */

export function extractPolicyText(): {
  url: string;
  title: string;
  text: string;
  truncated: boolean;
} {
  const MAX_CHARS = 200_000;
  const url = window.location.href;
  const title = document.title;

  // Remove noise elements first
  const cloned = document.body.cloneNode(true) as HTMLElement;
  const noiseSelectors = [
    'nav', 'header', 'footer', 'aside',
    'script', 'style', 'noscript',
    '[aria-hidden="true"]',
    '[style*="display:none"]',
    '[style*="display: none"]',
    '[style*="visibility:hidden"]',
    '.cookie-banner', '.cookie-notice',
    '.advertisement', '.ad', '.ads',
  ];
  noiseSelectors.forEach((sel) => {
    cloned.querySelectorAll(sel).forEach((el) => el.remove());
  });

  // Try to find the main content element
  let mainEl: Element =
    cloned.querySelector('main') ??
    cloned.querySelector('article') ??
    cloned.querySelector('[role="main"]') ??
    cloned;

  // If no main found, pick the largest text block among divs/sections
  if (mainEl === cloned) {
    const candidates = Array.from(cloned.querySelectorAll('div, section'));
    if (candidates.length > 0) {
      mainEl = candidates.reduce((best, el) => {
        return (el.textContent?.length ?? 0) > (best.textContent?.length ?? 0)
          ? el
          : best;
      }, candidates[0]);
    }
  }

  let text = mainEl.textContent ?? '';

  // Collapse whitespace
  text = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const truncated = text.length > MAX_CHARS;
  if (truncated) {
    text = text.slice(0, MAX_CHARS);
  }

  return { url, title, text, truncated };
}

