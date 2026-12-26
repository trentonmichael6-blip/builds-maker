import { communityOnline, useSession } from 'app/community/client';
import { play } from 'app/sounds/sounds';
import { useLocalSetting, writeLocalSetting } from 'app/utils/local-setting';
import { useEffect } from 'react';
import { canHaveNotes, getUnread } from './client';

const key = 'bm-notes';
const FRESH = 60_000;
const EVERY = 5 * 60_000;
interface Unread {
  user: string;
  unread: number;
  /** When a browser tab last asked. Shared, so ten tabs don't ask ten times. */
  at: number;
}

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Unread | null;
  } catch {
    return null;
  }
};
export const setUnread = (user: string, unread: number) =>
  writeLocalSetting(key, { user, unread, at: Date.now() });

/** The unread count: asked for on load, on coming back, and every five minutes while visible. */
export function useUnread() {
  const session = useSession();
  const user = session?.user.id;
  const [state] = useLocalSetting<Unread | null>(key, null);
  useEffect(() => {
    if (!communityOnline || !user) {
      return;
    }
    let stopped = false;
    const check = async () => {
      const old = saved();
      const mine = old?.user === user ? old : undefined;
      const now = Date.now();
      const fresh = mine && now - mine.at < FRESH && mine.at <= now;
      if (stopped || document.visibilityState !== 'visible' || fresh || !canHaveNotes()) {
        return;
      }
      // Claim this turn before asking, so another tab doesn't
      writeLocalSetting(key, { user, unread: mine?.unread ?? 0, at: now });
      try {
        const { unread } = await getUnread();
        setUnread(user, unread);
        if (mine && unread > mine.unread) {
          play('notice');
        }
      } catch {
        // Nothing to tell anyone. It asks again in a few minutes.
      }
    };
    check();
    const timer = setInterval(check, EVERY);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [user]);
  return state && state.user === user ? state.unread : 0;
}
