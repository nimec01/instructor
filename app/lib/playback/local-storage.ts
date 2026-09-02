import type { StorageAdapter } from './storage';

export function createLocalStorage(prefix: string, storage?: Storage): StorageAdapter {
  const store = storage ?? globalThis.localStorage;

  return {
    get(key: string) {
      try {
        const raw = store.getItem(prefix + key);
        if (raw === null) {
          return undefined;
        }
        return JSON.parse(raw);
      } catch {
        return undefined;
      }
    },
    set(key: string, value: unknown) {
      store.setItem(prefix + key, JSON.stringify(value));
    },
    remove(key: string) {
      store.removeItem(prefix + key);
    },
  };
}
