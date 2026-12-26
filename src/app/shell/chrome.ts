import { useLayoutEffect } from 'react';

/**
 * Hides the menus, notices and phone tabs while a page is on screen, for recording.
 * See-through also takes the background away, for OBS.
 */
export function useNoChrome(on = true, seeThrough = false) {
  useLayoutEffect(() => {
    if (on) {
      const names = seeThrough ? ['no-chrome', 'see-through'] : ['no-chrome'];
      document.documentElement.classList.add(...names);
      return () => document.documentElement.classList.remove(...names);
    }
  }, [on, seeThrough]);
}
