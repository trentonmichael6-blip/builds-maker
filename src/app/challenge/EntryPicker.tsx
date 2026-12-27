/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { ensureSession, listBuilds } from 'app/community/client';
import { Build } from 'app/community/types';
import { Empty, Problem, Waiting } from 'app/dim-ui/State';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Challenge.m.scss';
import { Challenge, enter } from './client';
import { hasItems } from './rules';

/** Pick one of your posted builds, or go and make one. The server checks the gear again. */
export default function EntryPicker({
  challenge,
  fresh,
  current,
  onClose,
  onEntered,
}: {
  challenge: Challenge;
  /** A build that was just posted for this */
  fresh?: string;
  current?: string;
  onClose: () => void;
  onEntered: () => Promise<void>;
}) {
  const [builds, setBuilds] = useState<Build[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let canceled = false;
    ensureSession()
      .then((s) =>
        listBuilds({ sort: 'new', mode: '', classType: '', q: '', page: 0, author: s.user.id }),
      )
      .then((r) => !canceled && setBuilds(r.builds))
      .catch((e) => !canceled && setError(errorMessage(e)));
    return () => {
      canceled = true;
    };
  }, []);

  const name = challenge.items.map((i) => i.name).join(' and ');
  const able = (b: Build) => !b.hidden && hasItems(challenge, b.loadout);
  const sorted = builds?.toSorted(
    (a, b) =>
      Number(b.id === fresh) - Number(a.id === fresh) ||
      Number(able(b)) - Number(able(a)) ||
      b.created - a.created,
  );
  const go = async (b: Build) => {
    setBusy(true);
    setError('');
    try {
      await enter(challenge.id, b.id);
      await onEntered();
    } catch (e) {
      setError(errorMessage(e));
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={styles.picker}>
      <div className={styles.head}>
        <h2>Pick your build</h2>
        <button type="button" className="dim-button" onClick={onClose}>
          Close
        </button>
      </div>
      <p>
        One build per person. Votes it already has don&apos;t count, so everyone starts at zero.
        {current && ' Swapping starts you at zero again.'}
      </p>
      {error && <Problem>{error}</Problem>}
      {!sorted && !error && <Waiting>Loading your builds</Waiting>}
      {sorted && !sorted.some(able) && (
        <Empty>None of the builds you posted uses {name} yet. Post one that does.</Empty>
      )}
      <ul className={styles.choices}>
        {sorted?.filter(able).map((b) => (
          <li key={b.id}>
            <span>
              <b>{b.title}</b> <span className={styles.dim}>{b.summary}</span>
            </span>
            {b.id === current ? (
              <span className={styles.dim}>Entered</span>
            ) : (
              <button
                type="button"
                disabled={busy}
                className={clsx('dim-button', b.id === fresh && styles.primary)}
                onClick={() => go(b)}
              >
                Enter this one
              </button>
            )}
          </li>
        ))}
      </ul>
      <Link className="dim-button" to="../builds/new?challenge=1">
        Make a new build for it
      </Link>
    </section>
  );
}
