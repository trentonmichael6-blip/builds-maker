import { act, communityOnline, eraseMyPosts, pushSync, signedOut } from 'app/community/client';
import { showNotification } from 'app/notifications/notifications';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import { exportLocalData } from 'app/storage/export-data';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { SyncStatus, useSyncStatus } from 'app/sync/sync';
import { errorMessage } from 'app/utils/errors';
import { useState } from 'react';
import * as styles from './MyData.m.scss';

/** Sign-in keys stay out of the file, since anyone who has them could act as you. */
const secret = /^(?:authorization|bm-session|stream-deck-auth|dimApi|oauth)/;

function browserData() {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(localStorage) as [string, string][]) {
    if (!secret.test(key)) {
      try {
        out[key] = JSON.parse(value);
      } catch {
        out[key] = value;
      }
    }
  }
  return out;
}

function saveFile(data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'builds-maker-my-data.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const forget = (name: string) =>
  new Promise<void>((done) => {
    const r = indexedDB.deleteDatabase(name);
    // Still open in another tab means it goes when that tab closes
    r.onsuccess = r.onerror = r.onblocked = () => done();
  });

/** Everything this site saved in the browser, sign-in included. */
async function clearBrowser() {
  localStorage.clear();
  sessionStorage.clear();
  await forget('keyval-store');
  if ('caches' in window) {
    await Promise.all((await window.caches.keys()).map((k) => window.caches.delete(k)));
  }
}

/** Download or erase what the site has about you. */
export default function MyData() {
  const dispatch = useThunkDispatch();
  const [sync, setSync] = useSyncStatus();
  const [busy, setBusy] = useState('');
  const [asking, setAsking] = useState(false);
  const [browserToo, setBrowserToo] = useState(false);
  const [error, setError] = useState('');
  const canAsk = communityOnline && !signedOut();

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy('');
    }
  };

  const save = () =>
    run('Getting your data…', async () => {
      const server = canAsk && {
        ...(await act<object>('GET', '/me/data')),
        synced: (await pushSync(0, false, [])).rows,
      };
      saveFile({
        ...(server && { server }),
        browser: browserData(),
        loadoutsAndTags: await dispatch(exportLocalData()),
      });
    });

  const erase = () =>
    run('Deleting…', async () => {
      const before = sync;
      // First, or this browser would save a new copy right after
      const off: SyncStatus = { on: false };
      setSync(off);
      try {
        await eraseMyPosts();
      } catch (e) {
        setSync(before);
        throw e;
      }
      for (const key of ['bm-results', 'bm-notes', 'bm-overlay-unsent', 'bm-sync-shadow']) {
        localStorage.removeItem(key);
      }
      if (browserToo) {
        await clearBrowser();
        window.location.assign($PUBLIC_PATH);
        return;
      }
      setAsking(false);
      showNotification({ type: 'success', title: 'Your account and data were deleted' });
    });

  return (
    <div className={styles.data}>
      <div className={styles.row}>
        <button type="button" className="dim-button" disabled={Boolean(busy)} onClick={save}>
          Download my data
        </button>
        {canAsk && !asking && (
          <button
            type="button"
            className="dim-button"
            disabled={Boolean(busy)}
            onClick={() => setAsking(true)}
          >
            Delete my account and data
          </button>
        )}
      </div>
      {!canAsk && communityOnline && (
        <p>
          You are signed out, so the download only has what is in this browser.{' '}
          <SignInLink className={styles.link}>Sign in</SignInLink> to get or delete what is on our
          server.
        </p>
      )}
      {asking && (
        <div className={styles.confirm} role="group" aria-label="Delete my account and data">
          <h3>Delete everything? This can&apos;t be undone.</h3>
          <p>
            This deletes your builds with their comments and votes, and your comments, votes,
            follows, matches, scores, ideas, setups, challenge entries, notifications, overlay,
            synced data and sign-ins on every device.
          </p>
          <p>
            If sync is on in another browser, turn it off there too. If you don&apos;t, that browser
            can save a new copy.
          </p>
          <label>
            <input
              type="checkbox"
              checked={browserToo}
              onChange={(e) => setBrowserToo(e.target.checked)}
            />{' '}
            Also clear what is saved in this browser. That includes loadouts, tags and your match
            log, and it signs you out.
          </label>
          <div className={styles.row}>
            <button
              type="button"
              className={styles.danger}
              disabled={Boolean(busy)}
              onClick={erase}
            >
              Yes, delete it all
            </button>
            <button
              type="button"
              className="dim-button"
              disabled={Boolean(busy)}
              onClick={() => setAsking(false)}
            >
              Keep my account
            </button>
          </div>
        </div>
      )}
      <p aria-live="polite">{busy || error}</p>
    </div>
  );
}
