import { useCallback, useEffect, useState } from 'react';

const PREFIX = 'bm-typed-';

function read<T>(name: string, start: T): T {
  try {
    const saved = sessionStorage.getItem(PREFIX + name);
    return saved === null ? start : (JSON.parse(saved) as T);
  } catch {
    return start;
  }
}

/**
 * Words someone is still typing. They survive a refresh, a sign-in and leaving the page by accident,
 * and go away when they are sent or the tab closes.
 */
export function useKept<T>(name: string, start: T) {
  const [value, setValue] = useState(() => read(name, start));
  const [blank] = useState(() => JSON.stringify(start));
  useEffect(() => {
    try {
      const now = JSON.stringify(value);
      if (now === blank) {
        sessionStorage.removeItem(PREFIX + name);
      } else {
        sessionStorage.setItem(PREFIX + name, now);
      }
    } catch {
      // Storage is full or off. The words are still on the page.
    }
  }, [name, value, blank]);
  const clear = useCallback(() => {
    sessionStorage.removeItem(PREFIX + name);
    setValue(JSON.parse(blank) as T);
  }, [name, blank]);
  return [value, setValue, clear] as const;
}
