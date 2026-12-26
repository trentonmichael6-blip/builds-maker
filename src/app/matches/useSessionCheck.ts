import { DestinyAccount } from 'app/accounts/destiny-account';
import { useCallback, useEffect, useRef, useState } from 'react';
import { explainError, loadMatches } from './api';
import { serverNow } from './clock';
import { changeLog } from './log';
import { MatchLog, latestSession, saveMatches } from './match-stats';

const minute = 60_000;
/** Matches can show up at Bungie.net this long after a session was stopped */
export const settling = 30 * minute;
/** After this it has long been complete */
const old = 24 * 60 * minute;
/** After a gap like this, more than a few matches may be new */
const longGap = 30 * minute;

/**
 * While a session runs, and for a while after it was stopped, ask for new matches of every kind
 * once a minute. The list on the page only loads the kind that is picked there.
 */
export function useSessionCheck(account: DestinyAccount, characterIds: string, log: MatchLog) {
  const latest = latestSession(log);
  const watch = latest && (!latest.end || serverNow() - latest.end < old) ? latest : undefined;
  const { start, end } = watch ?? {};
  const [checked, setChecked] = useState<number>();
  const [error, setError] = useState('');
  const run = useRef<() => void>(undefined);

  useEffect(() => {
    if (!start || !characterIds) {
      return;
    }
    let closed = false;
    let busy = false;
    let asked = 0;
    let answered = 0;
    let fails = 0;
    const check = async () => {
      if (busy) {
        return;
      }
      busy = true;
      asked = Date.now();
      try {
        const ids = characterIds.split(',');
        const matches =
          asked - answered > longGap
            ? await loadMatches(account, ids, 'all', start)
            : await loadMatches(account, ids, 'all', undefined, 10);
        if (!closed) {
          changeLog((l) => saveMatches(l, matches));
          answered = Date.now();
          fails = 0;
          setChecked(serverNow());
          setError('');
        }
      } catch (e) {
        fails++;
        if (!closed) {
          setError(explainError(e));
        }
      } finally {
        busy = false;
      }
    };
    run.current = check;
    check();
    const timer = setInterval(() => {
      const wait = minute * Math.min(5, 2 ** fails);
      if (
        !document.hidden &&
        (!end || serverNow() - end < settling) &&
        Date.now() - asked >= wait - 1000
      ) {
        check();
      }
    }, 10_000);
    // Picking the phone back up between games
    const onShow = () => {
      if (!document.hidden && Date.now() - asked > minute / 3) {
        check();
      }
    };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      closed = true;
      run.current = undefined;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [account, characterIds, start, end]);

  return { checked, error, checkNow: useCallback(() => run.current?.(), []) };
}
