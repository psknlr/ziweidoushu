/**
 * A small reactive value kept in localStorage: read once, written on every change, and shared by every
 * component that uses it. Keys start with `ziwei.` so the backup file includes them.
 */
import { useSyncExternalStore } from 'react';

export interface LocalStore<T> {
  get(): T;
  set(next: T | ((previous: T) => T)): void;
  subscribe(listener: () => void): () => void;
  /** Read again from storage (after a backup was restored, or another tab wrote). */
  reload(): void;
  use(): T;
  readonly key: string;
}

const stores = new Set<LocalStore<unknown>>();

export function localStore<T>(key: string, parse: (raw: string | null) => T, serialise: (value: T) => string = JSON.stringify): LocalStore<T> {
  const read = (): T => {
    try {
      return parse(typeof localStorage === 'undefined' ? null : localStorage.getItem(key));
    } catch {
      return parse(null);
    }
  };
  let value: T | undefined;
  let loaded = false;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (!loaded) {
      value = read();
      loaded = true;
    }
    return value as T;
  };
  const emit = () => {
    for (const fn of listeners) fn();
  };
  const store: LocalStore<T> = {
    key,
    get,
    set(next) {
      value = typeof next === 'function' ? (next as (previous: T) => T)(get()) : next;
      loaded = true;
      try {
        localStorage.setItem(key, serialise(value as T));
      } catch {
        // storage full or unavailable: the value lives for this session
      }
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reload() {
      value = read();
      loaded = true;
      emit();
    },
    use: () => useSyncExternalStore(store.subscribe, get, get),
  };
  stores.add(store as LocalStore<unknown>);
  return store;
}

/** Re-read every store: called after a backup is restored. */
export function reloadLocalStores(): void {
  for (const store of stores) store.reload();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    for (const store of stores) if (event.key === null || event.key === store.key) store.reload();
  });
}
