import { DestinyAccount } from 'app/accounts/destiny-account';
import { act, communityOnline, ensureSession, read, useSession } from 'app/community/client';
import { Look, OverlayData, cleanData, sessionToSend } from 'app/overlay/overlay-data';
import { SignInNeeded } from 'app/sign-in/sign-in';
import { errorMessage } from 'app/utils/errors';
import { noop } from 'app/utils/functions';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { learnClock, serverNow } from './clock';
import { readLog } from './log';

interface Answer {
  on: boolean;
  key?: string;
  data?: unknown;
  now: number;
}
export interface MyOverlay {
  /** Undefined until the server has said */
  on?: boolean;
  key?: string;
  data?: OverlayData;
}
/** When a button was pressed that the server hasn't heard about yet */
const unsentKey = 'bm-overlay-unsent';
const unsent = () => Number(localStorage.getItem(unsentKey)) || 0;
const retryAfter = 60_000;
const slowest = 5 * 60_000;

/** Line this device up with the server's clock, so Start and Stop land between the right matches. */
export async function setClock() {
  if (communityOnline) {
    const sent = Date.now();
    await read<{ now: number }>('/overlay/now').then((r) => learnClock(r.now, sent), noop);
  }
}

/**
 * Your own overlay. The server row only changes when something is pressed here, never by itself, so
 * a browser with an old match log can't undo what another one just started.
 */
export function useMyOverlay(account: DestinyAccount, characterIds: string) {
  const session = useSession();
  const user = session?.user?.id;
  const [mine, setMine] = useState<MyOverlay>({});
  /** Why the last change didn't get there */
  const [late, setLate] = useState('');
  /** Trying again by itself won't help, like when the server says no */
  const refused = useRef(false);
  const on = useRef(false);
  const line = useRef(Promise.resolve());
  const soon = useRef<ReturnType<typeof setTimeout>>(undefined);

  const me = useMemo(
    () => ({
      type: account.originalPlatformType,
      id: account.membershipId,
      characters: characterIds.split(',').filter(Boolean).slice(0, 5),
    }),
    [account, characterIds],
  );

  /** One at a time, in the order they were asked for. */
  const ask = useCallback((method: string, path: string, body?: () => unknown) => {
    const job = line.current.then(async () => {
      const sent = Date.now();
      const r = await act<Answer>(method, path, body?.());
      learnClock(r.now, sent);
      on.current = r.on;
      setMine({ on: r.on, key: r.key, data: cleanData(r.data) });
    });
    line.current = job.catch(() => undefined);
    return job;
  }, []);

  const send = useCallback(async () => {
    const at = unsent();
    if (!on.current || !at) {
      return;
    }
    refused.current = false;
    try {
      await ask('PUT', '/overlay', () => ({ session: sessionToSend(readLog()), at, account: me }));
      if (unsent() === at) {
        localStorage.removeItem(unsentKey);
      }
      setLate('');
    } catch (e) {
      if ((e as { status?: number }).status === 404) {
        // Turned off on another device
        on.current = false;
        localStorage.removeItem(unsentKey);
        setMine({ on: false });
        setLate('');
      } else {
        refused.current = [400, 403].includes((e as { status?: number }).status ?? 0);
        setLate(e instanceof SignInNeeded ? 'Sign in again to update it.' : errorMessage(e));
      }
    }
  }, [ask, me]);

  /** Call after starting, stopping or moving a match. */
  const changed = useCallback(
    (wait = 0) => {
      if (on.current) {
        localStorage.setItem(unsentKey, String(serverNow()));
        clearTimeout(soon.current);
        soon.current = setTimeout(send, wait);
      }
    },
    [send],
  );

  useEffect(() => {
    if (!communityOnline || !user || !characterIds) {
      on.current = false;
      setMine({});
      return;
    }
    // The rest of the page works without it
    ask('GET', '/overlay').then(send, () => undefined);
  }, [user, characterIds, ask, send]);

  // Phones lose their connection between games. Keep trying while the page is open.
  useEffect(() => {
    if (late) {
      let wait = retryAfter;
      let timer: ReturnType<typeof setTimeout>;
      const next = () => {
        timer = setTimeout(async () => {
          if (!document.hidden && !refused.current) {
            await send();
            wait = Math.min(wait * 2, slowest);
          }
          next();
        }, wait);
      };
      next();
      window.addEventListener('online', send);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('online', send);
      };
    }
  }, [late, send]);

  return {
    mine,
    late,
    changed,
    retry: send,
    turnOn: useCallback(async () => {
      await ensureSession();
      await ask('PUT', '/overlay', () => ({ on: true, account: me }));
      changed();
    }, [ask, me, changed]),
    turnOff: useCallback(() => ask('DELETE', '/overlay'), [ask]),
    newLink: useCallback(() => ask('POST', '/overlay/new-key'), [ask]),
    setOptions: useCallback(
      (o: { look?: Look; kinds?: OverlayData['kinds'] }) => ask('PUT', '/overlay', () => o),
      [ask],
    ),
  };
}
export type OverlayControls = ReturnType<typeof useMyOverlay>;
