export interface StorageAdapter {
  get: (key: string) => unknown | undefined;
  set: (key: string, value: unknown) => void;
  remove: (key: string) => void;
}

export function createMemoryStorage(): StorageAdapter {
  const data = new Map<string, unknown>();

  return {
    get(key) {
      return data.get(key);
    },
    set(key, value) {
      data.set(key, value);
    },
    remove(key) {
      data.delete(key);
    },
  };
}
