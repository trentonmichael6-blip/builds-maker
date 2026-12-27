/* eslint css-modules/no-unused-class: off -- the owner page's parts share one stylesheet */
import { complain } from 'app/community/VoteBox';
import * as styles from 'app/owner/Owner.m.scss';
import { errorMessage } from 'app/utils/errors';
import { useCallback, useEffect, useState } from 'react';
import { OwnerBadges as Data, endTesting, findPeople, giveBadge } from './client';

const day = (at: number) => new Date(at).toLocaleDateString();

/** Give or remove a badge, and say when testing is over. */
export default function OwnerBadges() {
  const [q, setQ] = useState('');
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    (name: string) =>
      findPeople(name).then(
        (d) => {
          setData(d);
          setError('');
        },
        (e) => setError(errorMessage(e)),
      ),
    [],
  );
  useEffect(() => {
    load('');
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await load(q);
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };

  const tick = (id: string, badge: string, on: boolean) => {
    // Right away, so the box doesn't look stuck
    setData(
      data && {
        ...data,
        people: data.people.map((p) =>
          p.id === id
            ? { ...p, badges: on ? [...p.badges, badge] : p.badges.filter((b) => b !== badge) }
            : p,
        ),
      },
    );
    run(() => giveBadge(id, badge, on));
  };

  return (
    <section>
      <h2>Badges</h2>
      {error && <p className={styles.error}>{error}</p>}
      {data && (
        <>
          <p>
            {data.ends
              ? `Day One is for people who joined before ${day(data.ends)}.`
              : 'Testing is still on, so everyone who joins gets Day One.'}{' '}
            <button
              type="button"
              className="dim-button"
              disabled={busy}
              onClick={() => run(() => endTesting(data.ends ? null : Date.now()))}
            >
              {data.ends ? 'Turn testing back on' : 'End testing now'}
            </button>
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              load(q);
            }}
          >
            <label>
              Find someone to give or remove a badge{' '}
              <input
                type="search"
                name="person"
                value={q}
                maxLength={40}
                placeholder="Bungie name"
                onChange={(e) => setQ(e.target.value)}
              />
            </label>{' '}
            <button type="submit" className="dim-button" disabled={busy || !q.trim()}>
              Find
            </button>
          </form>
          <ul className={styles.list}>
            {data.people.map((p) => (
              <li key={p.id}>
                <div className={styles.what}>
                  <b>{p.name}</b>
                  <p>
                    {data.badges.map((b) => (
                      <label key={b.id} className={styles.tick}>
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={p.badges.includes(b.id)}
                          onChange={(e) => tick(p.id, b.id, e.target.checked)}
                        />
                        {b.name}
                      </label>
                    ))}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
