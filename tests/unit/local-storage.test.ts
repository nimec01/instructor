import { describe, expect, it } from 'vitest';
import { createLocalStorage } from '~/lib/playback/local-storage';

function createMockStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key) {
      return data.get(key) ?? null;
    },
    key(index) {
      return [
        ...data.keys(),
      ][index] ?? null;
    },
    removeItem(key) {
      data.delete(key);
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

describe('createLocalStorage', () => {
  it('returns a StorageAdapter backed by the provided Storage', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('test:', mock);

    storage.set('key', { value: 42 });
    expect(storage.get('key')).toEqual({ value: 42 });
  });

  it('returns undefined for missing keys', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('test:', mock);

    expect(storage.get('missing')).toBeUndefined();
  });

  it('removes a stored value', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('test:', mock);

    storage.set('key', 'value');
    storage.remove('key');
    expect(storage.get('key')).toBeUndefined();
  });

  it('overwrites an existing value', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('test:', mock);

    storage.set('key', 'first');
    storage.set('key', 'second');
    expect(storage.get('key')).toBe('second');
  });

  it('namespaces keys with the provided prefix', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('prefix:', mock);

    storage.set('hello', 'world');
    expect(mock.getItem('prefix:hello')).toBe('"world"');
  });

  it('handles string values', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('test:', mock);

    storage.set('str', 'hello');
    expect(storage.get('str')).toBe('hello');
  });

  it('handles number values', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('test:', mock);

    storage.set('num', 42);
    expect(storage.get('num')).toBe(42);
  });

  it('handles null values', () => {
    const mock = createMockStorage();
    const storage = createLocalStorage('test:', mock);

    storage.set('nil', null);
    expect(storage.get('nil')).toBeNull();
  });

  it('returns undefined for corrupt JSON', () => {
    const mock = createMockStorage();
    mock.setItem('test:bad', '{invalid json');
    const storage = createLocalStorage('test:', mock);

    expect(storage.get('bad')).toBeUndefined();
  });
});
