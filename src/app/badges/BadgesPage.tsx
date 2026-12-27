/* eslint css-modules/no-unused-class: off -- the badge parts share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { communityOnline, ensureSession, signedOut, useSession } from 'app/community/client';
import Progress from 'app/dim-ui/Progress';
import { Problem, Waiting } from 'app/dim-ui/State';
import { sendExtras } from 'app/extras/extras';
import { showNotification } from 'app/notifications/notifications';
import { askToSignIn$ } from 'app/sign-in/sign-in';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import BadgeArt from './BadgeArt';
import * as styles from './Badges.m.scss';
import { MyBadges, SHOWN, getBadges, saveBadges } from './client';

/** Every badge, how to get it, and which ones to wear. */
export default function BadgesPage() {
  usePageTitle('Titles and Badges');
  const session = useSession();
  const user = session?.user.id;
  const [mine, setMine] = useState<MyBadges>();
  const [error, setError] = useState('');

  const [tries, setTries] = useState(0);
  useEffect(() => {
    let canceled = false;
    setError('');
    if (communityOnline) {
      sendExtras()
        .then(getBadges)
        .then(
          (b) => !canceled && setMine(b),
          (e) => !canceled && setError(errorMessage(e)),
        );
    }
    return () => {
      canceled = true;
    };
  }, [user, tries]);

  const list = mine?.badges ?? [];
  const have = list.filter((b) => b.created);
  const known = mine?.title !== undefined;
  // Until someone picks, their page shows the newest ones
  const shown =
    mine?.shown ??
    have
      .toSorted((a, b) => b.created! - a.created!)
      .slice(0, SHOWN)
      .map((b) => b.id);

  const save = async (next: { title?: string; shown?: string[] }) => {
    if (!mine) {
      return;
    }
    const p = { title: next.title ?? mine.title ?? '', shown: next.shown ?? mine.shown ?? null };
    setMine({ ...mine, ...p });
    try {
      await saveBadges(p);
      showNotification({ type: 'success', title: 'Saved' });
    } catch (e) {
      setMine(mine);
      complain(e);
    }
  };

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Titles and Badges</h1>
      <p>You earn these by using the site. Wear one as a title beside your name.</p>
      {error && <Problem onRetry={() => setTries(tries + 1)}>{error}</Problem>}
      {!mine && !error && communityOnline && <Waiting>Loading badges</Waiting>}
      {!communityOnline && <p>Badges need the community server, which is off here.</p>}
      {mine && !known && (
        <p>
          <button
            type="button"
            className="dim-button"
            onClick={() =>
              signedOut()
                ? askToSignIn$.next('see your badges')
                : ensureSession().catch((e: unknown) => complain(e))
            }
          >
            {signedOut() ? 'Sign in to see yours' : 'Show mine'}
          </button>
        </p>
      )}
      {known && (
        <div className={styles.pick}>
          <label>
            <span>Your title</span>
            <select
              name="title"
              value={mine.title}
              disabled={!have.length}
              onChange={(e) => save({ title: e.target.value })}
            >
              <option value="">{have.length ? 'No title' : 'Earn a badge first'}</option>
              {have.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <span>
            {have.length} of {list.length} earned.{' '}
            <Link to={`../creators/${user}`}>See my page</Link>
          </span>
        </div>
      )}
      <ul className={styles.grid}>
        {list.map((b) => (
          <li key={b.id} className={clsx(b.created && styles.have)}>
            <BadgeArt id={b.id} locked={known && !b.created} />
            <div>
              <h2>{b.name}</h2>
              {b.how && <p>{b.how}</p>}
              {b.created ? (
                <>
                  <p className={styles.dim}>Earned {new Date(b.created).toLocaleDateString()}</p>
                  <label>
                    <input
                      type="checkbox"
                      checked={shown.includes(b.id)}
                      disabled={!shown.includes(b.id) && shown.length >= SHOWN}
                      onChange={(e) =>
                        save({
                          shown: e.target.checked
                            ? [...shown, b.id]
                            : shown.filter((id) => id !== b.id),
                        })
                      }
                    />
                    Show it on my page
                  </label>
                </>
              ) : (
                b.now !== undefined &&
                b.need > 1 && <Progress now={b.now} max={b.need} label={`${b.now} of ${b.need}`} />
              )}
            </div>
          </li>
        ))}
      </ul>
      {known && have.length > 0 && <p className={styles.dim}>Up to {SHOWN} show on your page.</p>}
      <p className={styles.dim}>
        Votes from yourself, hidden or deleted posts and accounts younger than a day don&apos;t
        count.
      </p>
    </div>
  );
}
