import type { StorageAdapter } from '~/lib/playback/storage';
import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '~/lib/playback/storage';

describe('storage adapter', () => {
  describe('memoryStorageAdapter', () => {
    it('returns undefined for a key that has not been set', () => {
      const storage = createMemoryStorage();

      expect(storage.get('missing')).toBeUndefined();
    });

    it('stores and retrieves a JSON-serializable value', () => {
      const storage = createMemoryStorage();
      storage.set('count', 42);

      expect(storage.get('count')).toBe(42);
    });

    it('overwrites a previously stored value', () => {
      const storage = createMemoryStorage();
      storage.set('key', 'first');
      storage.set('key', 'second');

      expect(storage.get('key')).toBe('second');
    });

    it('removes a stored key', () => {
      const storage = createMemoryStorage();
      storage.set('key', 'value');
      storage.remove('key');

      expect(storage.get('key')).toBeUndefined();
    });

    it('removing a missing key is a no-op', () => {
      const storage = createMemoryStorage();

      expect(() => storage.remove('missing')).not.toThrow();
    });

    it('stores complex nested objects', () => {
      const storage = createMemoryStorage();
      const data = {
        steps: ['a', 'b'],
        nested: { x: 1 },
      };
      storage.set('complex', data);

      expect(storage.get('complex')).toEqual(data);
    });
  });

  describe('satisfies StorageAdapter interface', () => {
    it('accepts MemoryStorageAdapter as a StorageAdapter', () => {
      const adapter: StorageAdapter = createMemoryStorage();

      adapter.set('test', 'value');
      expect(adapter.get('test')).toBe('value');
    });
  });
});
