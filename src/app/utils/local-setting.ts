import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  const cached = cache.get(key);
  if (cached?.raw === raw && cached) {
    return cached.value as T;
  }
  let value: unknown = fallback;
  try {
    value = raw === null ? fallback : JSON.parse(raw);
  } catch {}
  cache.set(key, { raw, value });
  return value as T;
}

/** Save a value from outside a component, and update everything showing it. */
export function writeLocalSetting(key: string, value: unknown) {
  if (value === undefined) {
    localStorage.removeItem(key);
  } else {
    localStorage.setItem(key, JSON.stringify(value));
  }
  for (const l of listeners) {
    l();
  }
}

/** Hear about every saved value that changes, in this tab or another one. */
export function onLocalSettingChange(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** A small value that lives in this browser and updates every component using it. */
export function useLocalSetting<T>(key: string, fallback: T): [T, (value: T) => void] {
  const value = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      window.addEventListener('storage', onChange);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener('storage', onChange);
      };
    },
    () => read(key, fallback),
  );
  const setValue = useCallback(
    (next: T) => {
      writeLocalSetting(key, next);
    },
    [key],
  );
  return [value, setValue];
}
