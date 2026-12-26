import { useEffect } from 'react';

/** Hides the menus, notices and phone tabs while a page is on screen, for recording. */
export function useNoChrome(on = true) {
  useEffect(() => {
    if (on) {
      document.documentElement.classList.add('no-chrome');
      return () => document.documentElement.classList.remove('no-chrome');
    }
  }, [on]);
}
