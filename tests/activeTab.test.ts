import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveActiveTab } from '../src/lib/activeTab.js';

const query = vi.fn();
const getLastFocused = vi.fn();

describe('resolveActiveTab', () => {
  beforeEach(() => {
    query.mockReset();
    getLastFocused.mockReset();
    vi.stubGlobal('chrome', { tabs: { query }, windows: { getLastFocused } });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('returns the active tab in the last focused window', async () => {
    const url = 'http://localhost:3000/policy-long';
    query.mockResolvedValue([{ id: 7, url, title: 'Global Privacy Policy' }]);

    await expect(resolveActiveTab()).resolves.toEqual({
      tabId: 7,
      url,
      title: 'Global Privacy Policy',
    });
    expect(query).toHaveBeenCalledWith({ active: true, lastFocusedWindow: true });
    expect(getLastFocused).not.toHaveBeenCalled();
  });

  it('picks the active tab from the populated window when the query is empty', async () => {
    const url = 'https://example.com/privacy';
    query.mockResolvedValue([]);
    getLastFocused.mockResolvedValue({
      tabs: [
        { id: 7, url: 'https://example.org/', active: false },
        { id: 8, url, active: true },
      ],
    });

    await expect(resolveActiveTab()).resolves.toEqual({ tabId: 8, url, title: '' });
    expect(getLastFocused).toHaveBeenCalledWith({ populate: true });
  });

  it('returns null when neither lookup finds an active tab', async () => {
    query.mockResolvedValue([]);
    getLastFocused.mockResolvedValue({
      tabs: [{ id: 8, url: 'https://example.com/', active: false }],
    });

    await expect(resolveActiveTab()).resolves.toBeNull();
  });

  it('returns null when the active tab has no URL yet', async () => {
    query.mockResolvedValue([{ id: 7 }]);

    await expect(resolveActiveTab()).resolves.toBeNull();
  });

  it.each(['chrome://settings/', 'chrome-extension://test/panel.html', 'edge://settings/', 'about:blank'])(
    'ignores the restricted URL %s',
    async (url) => {
      query.mockResolvedValue([{ id: 7, url }]);

      await expect(resolveActiveTab()).resolves.toBeNull();
      expect(getLastFocused).not.toHaveBeenCalled();
    }
  );

  it('also ignores restricted URLs returned by the fallback', async () => {
    query.mockResolvedValue([]);
    getLastFocused.mockResolvedValue({ tabs: [{ id: 7, active: true, url: 'chrome://newtab/' }] });

    await expect(resolveActiveTab()).resolves.toBeNull();
  });
});
