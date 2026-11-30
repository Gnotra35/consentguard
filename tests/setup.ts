import '@testing-library/jest-dom';

const mockStorage: Record<string, unknown> = {};

global.chrome = {
  storage: {
    local: {
      get: (
        keys: string | string[] | null,
        callback: (result: Record<string, unknown>) => void
      ) => {
        if (keys === null) {
          callback({ ...mockStorage });
          return;
        }
        const keyArr = Array.isArray(keys) ? keys : [keys];
        const result: Record<string, unknown> = {};
        keyArr.forEach((k) => {
          result[k] = mockStorage[k];
        });
        callback(result);
      },
      set: (items: Record<string, unknown>, callback?: () => void) => {
        Object.assign(mockStorage, items);
        callback?.();
      },
      remove: (keys: string | string[], callback?: () => void) => {
        const keyArr = Array.isArray(keys) ? keys : [keys];
        keyArr.forEach((k) => {
          delete mockStorage[k];
        });
        callback?.();
      },
    },
    onChanged: {
      addListener: () => {},
      removeListener: () => {},
    },
  },
  runtime: {
    sendMessage: (message: { type?: string }) =>
      Promise.resolve(
        message.type === 'GET_ACTIVE_TAB'
          ? { ok: false, error: 'No active tab in test fixture' }
          : { ok: true, data: {} }
      ),
    onMessage: { addListener: () => {}, removeListener: () => {} },
    lastError: undefined,
  },
  tabs: {
    sendMessage: () => Promise.resolve({ ok: true, data: {} }),
    onActivated: { addListener: () => {}, removeListener: () => {} },
    onUpdated: { addListener: () => {}, removeListener: () => {} },
  },
  scripting: {
    executeScript: () => Promise.resolve([{ result: null }]),
  },
  identity: {
    getAuthToken: (_: unknown, cb: (token: string) => void) => {
      cb('mock-token');
    },
  },
  action: {
    setBadgeText: () => Promise.resolve(),
    setBadgeBackgroundColor: () => Promise.resolve(),
  },
  sidePanel: {
    open: () => Promise.resolve(),
    setPanelBehavior: () => Promise.resolve(),
  },
} as unknown as typeof chrome;
