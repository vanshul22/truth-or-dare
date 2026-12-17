import { STORAGE_KIND, type StorageKind } from "./constants";

/** The slice of `Storage` the entry flows use. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The browser's storage, or null when it is blocked (some private windows, strict settings).
 * Reading the property itself can throw, so it is wrapped. Callers must work without storage.
 */
export function browserStorage(kind: StorageKind): KeyValueStorage | null {
  try {
    return kind === STORAGE_KIND.LOCAL ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

/** A throw-away store for tests, and for a visit where the browser blocks storage. */
export function createMemoryStorage(): KeyValueStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

/** The parsed value, or `undefined` when it is missing, unreadable or not JSON. Never throws. */
export function readJson(storage: KeyValueStorage | null, key: string): unknown {
  try {
    const text = storage?.getItem(key);
    return text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

/** True when the value was stored. A full or blocked store returns false instead of throwing. */
export function writeJson(storage: KeyValueStorage | null, key: string, value: unknown): boolean {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(storage: KeyValueStorage | null, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
}
