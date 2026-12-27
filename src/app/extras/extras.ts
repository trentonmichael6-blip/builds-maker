import { act } from 'app/community/client';
import { showNotification } from 'app/notifications/notifications';
import { noop } from 'app/utils/functions';

const key = 'bm-extras';
const all = ['a', 'b', 'c'];
export type Extra = 'a' | 'b' | 'c';

function read(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(list) ? all.filter((x) => list.includes(x)) : [];
  } catch {
    return [];
  }
}
const signedIn = () => {
  try {
    return Boolean(localStorage.getItem('bm-session'));
  } catch {
    return false;
  }
};
const send = (codes: string[]) => act('POST', '/badges/found', { codes });

/** For the Badges page: things found before signing in still count. */
export const sendExtras = async () => {
  const codes = read();
  if (codes.length && signedIn()) {
    await send(codes).catch(noop);
  }
};

/** Says it once in this browser. Quiet, and it goes away by itself. */
export function foundExtra(which: Extra, title: string) {
  const had = read();
  if (had.includes(which)) {
    return;
  }
  const now = [...had, which];
  try {
    localStorage.setItem(key, JSON.stringify(now));
  } catch {}
  const done = now.length === all.length;
  showNotification({
    type: 'info',
    title,
    body: done
      ? signedIn()
        ? 'That was all 3. Look at your badges.'
        : 'That was all 3. Sign in and open Titles and Badges.'
      : `Secret ${now.length} of ${all.length}.`,
    duration: 6000,
  });
  if (signedIn()) {
    // It is saved here, so the Badges page tries again
    send(now).catch(noop);
  }
}

/** Counts quick repeats: true on the nth one inside `within` ms of the first. */
export function quick(n: number, within: number) {
  let times: number[] = [];
  return (now = Date.now()) => {
    times = [...times.filter((t) => now - t < within), now];
    if (times.length < n) {
      return false;
    }
    times = [];
    return true;
  };
}
