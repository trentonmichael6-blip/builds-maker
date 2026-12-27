/* eslint css-modules/no-unused-class: off -- the owner page's parts share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { Empty, Problem, Waiting } from 'app/dim-ui/State';
import useConfirm from 'app/dim-ui/useConfirm';
import { ago } from 'app/notify/words';
import { errorMessage } from 'app/utils/errors';
import { useEffect, useState } from 'react';
import * as styles from './Owner.m.scss';
import { Bug, dropBug, getBugs } from './client';

/** Pages on screen at first, so a busy day doesn't push the rest of this page away */
const FEW = 5;

/** What people reported, by page, newest first. Nobody knows who sent them. */
export default function BugList() {
  const [bugs, setBugs] = useState<Bug[]>();
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();
  const load = () => {
    setError('');
    getBugs().then(setBugs, (e) => setError(errorMessage(e)));
  };
  useEffect(load, []);

  const drop = async (list: Bug[]) => {
    if (list.length > 1 && !(await confirm(`Delete these ${list.length} reports?`))) {
      return;
    }
    setBusy(true);
    try {
      for (const b of list) {
        await dropBug(b.id);
        setBugs((old) => old?.filter((x) => x.id !== b.id));
      }
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  const pages = [...Map.groupBy(bugs ?? [], (b) => b.page)];

  return (
    <section>
      {dialog}
      <h2>Bug reports{bugs && bugs.length > 0 && ` (${bugs.length})`}</h2>
      {error && <Problem onRetry={load}>{error}</Problem>}
      {!bugs && !error && <Waiting>Loading bug reports</Waiting>}
      {bugs?.length === 0 && <Empty>No bug reports.</Empty>}
      <ul className={styles.list}>
        {pages.slice(0, all ? undefined : FEW).map(([page, list]) => (
          <li key={page}>
            <div className={styles.what}>
              <b>{page || 'No page given'}</b>
              <ul className={styles.bugs}>
                {list.map((b) => (
                  <li key={b.id}>
                    <div>
                      <p dir="auto">{b.message}</p>
                      <span className={styles.dim}>
                        {b.device}
                        {b.site && `, version ${b.site}`}, {ago(b.created)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="dim-button"
                      disabled={busy}
                      onClick={() => drop([b])}
                    >
                      Done
                    </button>
                  </li>
                ))}
              </ul>
              {list.length > 1 && (
                <button
                  type="button"
                  className="dim-button"
                  disabled={busy}
                  onClick={() => drop(list)}
                >
                  All {list.length} done
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!all && pages.length > FEW && (
        <p>
          <button type="button" className="dim-button" onClick={() => setAll(true)}>
            Show {pages.length - FEW} more pages
          </button>
        </p>
      )}
    </section>
  );
}
