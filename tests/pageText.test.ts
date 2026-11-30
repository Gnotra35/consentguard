import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPageText } from '../src/lib/messaging.js';

describe('getPageText scripting fallback', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads an already-open demo tab when its content script is unavailable', async () => {
    const page = {
      url: 'http://localhost:3000/policy-long',
      title: 'Global Privacy Policy',
      text: 'Demo policy',
      truncated: false,
    };
    vi.spyOn(chrome.tabs, 'sendMessage').mockImplementation(async () => {
      throw new Error('Receiving end does not exist.');
    });
    const executeScript = vi.spyOn(chrome.scripting, 'executeScript')
      .mockImplementation(async () => [{ result: page }]);

    await expect(getPageText(7)).resolves.toEqual(page);
    expect(executeScript).toHaveBeenCalledWith({
      target: { tabId: 7 },
      func: expect.any(Function),
    });
  });

  it('explains how to grant access when Chrome blocks extraction', async () => {
    vi.spyOn(chrome.tabs, 'sendMessage').mockImplementation(async () => {
      throw new Error('Receiving end does not exist.');
    });
    vi.spyOn(chrome.scripting, 'executeScript').mockImplementation(async () => {
      throw new Error(
        'Cannot access contents of url "http://localhost:3000/policy-long". Extension manifest must request permission to access this host.'
      );
    });

    await expect(getPageText(7)).rejects.toThrow('Click the ConsentGuard icon in the Chrome toolbar');
  });
});
