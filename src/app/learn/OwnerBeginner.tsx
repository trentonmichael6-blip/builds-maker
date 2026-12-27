/* eslint css-modules/no-unused-class: off -- the owner page's parts share one stylesheet */
import { complain } from 'app/community/VoteBox';
import * as styles from 'app/owner/Owner.m.scss';
import { errorMessage } from 'app/utils/errors';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { needsText } from './BeginnerBox';
import { BeginnerList, judgeBeginner, listBeginner } from './client';
import { useStale } from './guides';

const classNames = ['Titan', 'Hunter', 'Warlock', 'Any class'];

/** For the owner: which beginner builds are missing, which ones wait for a yes, and old guides. */
export default function OwnerBeginner() {
  const [data, setData] = useState<BeginnerList>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const old = useStale();
  const load = useCallback(
    () => listBeginner().then(setData, (e) => setError(errorMessage(e))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);
  const judge = async (build: string, on: boolean) => {
    setBusy(true);
    try {
      await judgeBeginner(build, on);
      await load();
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section>
      <h2>New players</h2>
      {error && <p className={styles.error}>{error}</p>}
      {data && (
        <>
          {data.missing.length > 0 && (
            <>
              <p>
                <b>Beginner builds to make.</b> New players see &quot;coming soon&quot; for these.
              </p>
              <ul>
                {data.missing.map((m) => (
                  <li key={`${m.classType}${m.kind}`}>
                    {classNames[m.classType]} {m.kind}
                    {m.free && ', one that is free to play'}
                  </li>
                ))}
              </ul>
              <p className={styles.dim}>
                Post the build, then open it and use &quot;Is this good for new players?&quot;.
              </p>
            </>
          )}
          <ul className={styles.list}>
            {data.asked.map((b) => (
              <li key={b.build}>
                <div className={styles.what}>
                  <Link to={`../builds/${b.build}`}>
                    {b.title} {b.version}
                  </Link>{' '}
                  by {b.name}, {classNames[b.class]}
                  {b.ok ? ', has the tag' : ', waiting for you'}
                  <p className={styles.quote}>{b.sheet.why}</p>
                  <p className={styles.dim}>
                    {b.sheet.free
                      ? 'Says it is free to play.'
                      : b.sheet.needs.length
                        ? `Needs ${needsText(b.sheet.needs)}.`
                        : 'No free to play label.'}
                    {b.found.unsure.length > 0 &&
                      ` Bungie's data doesn't say where these come from: ${b.found.unsure.join(', ')}.`}
                  </p>
                </div>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className="dim-button"
                    disabled={busy}
                    onClick={() => judge(b.build, !b.ok)}
                  >
                    {b.ok ? 'Take the tag off' : 'Give it the tag'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {old.length > 0 ? (
        <p>
          <b>Guides to check again,</b> because Destiny changed:{' '}
          {old.map((g, i) => (
            <span key={g.id}>
              {i > 0 && ', '}
              <Link to={`/learn/${g.id}`}>{g.title}</Link>
            </span>
          ))}
          .
        </p>
      ) : (
        <p className={styles.dim}>The beginner guides still match the game.</p>
      )}
    </section>
  );
}
