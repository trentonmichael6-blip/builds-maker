import { currentAccountSelector } from 'app/accounts/selectors';
import { communityOnline, eraseSync } from 'app/community/client';
import useConfirm from 'app/dim-ui/useConfirm';
import { showNotification } from 'app/notifications/notifications';
import { placeOf } from 'app/shell/menu';
import { refresh$ } from 'app/shell/refresh-events';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { RootState } from 'app/store/types';
import { errorMessage } from 'app/utils/errors';
import { useEventBusListener } from 'app/utils/hooks';
import { onLocalSettingChange } from 'app/utils/local-setting';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useLocation } from 'react-router';
import * as styles from './Sync.m.scss';
import { syncNow, turnOffSync, turnOnSync, useSyncStatus } from './sync';

/** Pages with something on them that sync would save */
const worthIt = ['/loadouts', '/wishlist', '/matches', '/tiers'];

/** Keeps this browser in step with the saved copy, and offers to turn sync on once. */
export default function Sync() {
  const dispatch = useThunkDispatch();
  const [status, setStatus] = useSyncStatus();
  const account = useSelector(currentAccountSelector);
  const profiles = useSelector((s: RootState) => s.dimApi.profiles);
  const timer = useRef(0);
  const place = placeOf(useLocation().pathname);
  const on = communityOnline && Boolean(status.on) && Boolean(account);

  const soon = useCallback(
    (wait: number) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => dispatch(syncNow()), wait);
    },
    [dispatch],
  );

  useEffect(() => {
    if (on) {
      soon(2500);
    }
  }, [on, profiles, soon]);

  useEffect(() => {
    if (!on) {
      return;
    }
    const back = () => {
      // Leaving: send right away. Coming back: see what changed elsewhere.
      soon(document.visibilityState === 'visible' ? 500 : 0);
    };
    const stop = onLocalSettingChange(() => soon(2500));
    document.addEventListener('visibilitychange', back);
    const every = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        soon(0);
      }
    }, 3 * 60_000);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', back);
      window.clearInterval(every);
      window.clearTimeout(timer.current);
    };
  }, [on, soon]);
  useEventBusListener(
    refresh$,
    useCallback(() => {
      if (on) {
        soon(1500);
      }
    }, [on, soon]),
  );

  if (
    !communityOnline ||
    account?.destinyVersion !== 2 ||
    status.on !== undefined ||
    !worthIt.includes(place)
  ) {
    return null;
  }
  return (
    <div className={styles.offer} role="region" aria-label="Sync">
      <span>
        <b>Keep your loadouts on every device?</b> Sync also saves your wishlist, scores, tags,
        drafts and match log.
      </span>
      <span className={styles.buttons}>
        <button
          type="button"
          className={styles.yes}
          onClick={async () => {
            await dispatch(turnOnSync());
            showNotification({ type: 'success', title: 'Sync is on' });
          }}
        >
          Turn on sync
        </button>
        <button type="button" className="dim-button" onClick={() => setStatus({ on: false })}>
          Not now
        </button>
      </span>
    </div>
  );
}

export function SyncSettings() {
  const dispatch = useThunkDispatch();
  const [status] = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();
  if (!communityOnline) {
    return null;
  }
  const run = (fn: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      showNotification({ type: 'error', title: "That didn't work", body: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section id="sync">
      {dialog}
      <h2>Sync</h2>
      <div className="setting">
        <p>
          Saves your loadouts, tags, wishlist, scores, build drafts and match log to your account,
          so they show up on every device you sign in on.
        </p>
        {status.on && (
          <p role="status">
            {status.error
              ? `Sync had a problem: ${status.error}`
              : status.last
                ? `Last synced ${new Date(status.last).toLocaleString()}`
                : 'Syncing…'}
          </p>
        )}
        <div className={styles.buttons}>
          {status.on ? (
            <>
              <button
                type="button"
                className="dim-button"
                disabled={busy}
                onClick={run(() => dispatch(syncNow(true)))}
              >
                Sync now
              </button>
              <button type="button" className="dim-button" onClick={turnOffSync}>
                Turn off on this device
              </button>
              <button
                type="button"
                className="dim-button"
                disabled={busy}
                onClick={run(async () => {
                  if (
                    await confirm(
                      'Delete the synced copy? What is saved in this browser stays. Sync turns off here.',
                    )
                  ) {
                    await eraseSync();
                    turnOffSync();
                    showNotification({ type: 'success', title: 'Synced copy deleted' });
                  }
                })}
              >
                Delete synced copy
              </button>
            </>
          ) : (
            <button
              type="button"
              className={styles.yes}
              disabled={busy}
              onClick={run(() => dispatch(turnOnSync()))}
            >
              Turn on sync
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
