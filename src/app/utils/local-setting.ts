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
      localStorage.setItem(key, JSON.stringify(next));
      for (const l of listeners) {
        l();
      }
    },
    [key],
  );
  return [value, setValue];
}
