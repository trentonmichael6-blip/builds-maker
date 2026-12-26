/* eslint css-modules/no-unused-class: off -- shares a stylesheet with BeatScore */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { Build } from 'app/community/types';
import useConfirm from 'app/dim-ui/useConfirm';
import { useD2Definitions } from 'app/manifest/selectors';
import { explainError } from 'app/matches/api';
import { useCharacters } from 'app/results/useResults';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import * as styles from './Beat.m.scss';
import { Beat, Metric, Played, fits, minKills, modeName, scoreOf } from './scores';
import { history, setTarget } from './send';

const rows = 8;

/** The owner picks one of his recent matches for others to beat. */
export default function SetTarget({
  build,
  account,
  onSet,
  onClose,
}: {
  build: Build;
  account: DestinyAccount;
  onSet: (beat: Beat) => void;
  onClose: () => void;
}) {
  const defs = useD2Definitions();
  const characters = useCharacters();
  const [metric, setMetric] = useState<Metric>('kills');
  const [matches, setMatches] = useState<Played[]>();
  const [error, setError] = useState('');
  const [show, setShow] = useState(rows);
  const [busy, setBusy] = useState('');
  /** Match ID -> why the server didn't take it */
  const [failed, setFailed] = useState<{ [id: string]: string }>({});
  const [dialog, confirm] = useConfirm();

  const load = useCallback(() => {
    setError('');
    history(account, characters, build).then(
      (all) => setMatches(all.filter((m) => fits(build, m))),
      (e) => setError(explainError(e)),
    );
  }, [account, characters, build]);
  useEffect(load, [load]);

  const kdWorks = ['PvP', 'Gambit', 'Any'].includes(build.mode);
  const list = matches?.filter(
    (m) => metric === 'kills' || (m.won !== undefined && m.k >= minKills),
  );
  const map = (m: Played) => {
    const a = defs?.Activity.getOptional(m.map);
    return a?.originalDisplayProperties?.name || a?.displayProperties.name || 'Unknown map';
  };
  const pick = async (m: Played) => {
    setBusy(m.id);
    setFailed(({ [m.id]: _, ...rest }) => rest);
    try {
      try {
        onSet(await setTarget(build.id, m.id, metric, false));
      } catch (e) {
        // Others have sent scores in already
        if ((e as { status?: number }).status !== 409) {
          throw e;
        }
        if (await confirm(errorMessage(e), { okLabel: 'Start over with this match' })) {
          onSet(await setTarget(build.id, m.id, metric, true));
        }
      }
    } catch (e) {
      setFailed((f) => ({ ...f, [m.id]: errorMessage(e) }));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className={styles.picker}>
      {dialog}
      <div className={styles.actions}>
        <h3>Pick a match for others to beat</h3>
        <button type="button" className="dim-button" onClick={onClose}>
          Close
        </button>
      </div>
      {kdWorks && (
        <div className={styles.actions} role="group" aria-label="What to beat">
          {(['kills', 'kd'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={metric === m}
              className={clsx('dim-button', { selected: metric === m })}
              onClick={() => {
                setMetric(m);
                setFailed({});
              }}
            >
              {m === 'kd' ? 'Best K/D' : 'Most kills'}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p>
          {error}{' '}
          <button type="button" className={styles.link} onClick={load}>
            Try again
          </button>
        </p>
      )}
      {!matches && !error && <p>Loading your matches…</p>}
      {list?.length === 0 && (
        <p>
          {metric === 'kd'
            ? `No recent matches with ${minKills} kills on this class.`
            : 'No recent finished matches on this class and in this activity.'}{' '}
          Bungie&apos;s data can be a few minutes behind.
        </p>
      )}
      <ul className={styles.matches}>
        {list?.slice(0, show).map((m) => (
          <li key={m.id}>
            <button type="button" disabled={Boolean(busy)} onClick={() => pick(m)}>
              <span>
                <b>{map(m)}</b>
                <small>
                  {modeName(m.mode) && `${modeName(m.mode)}, `}
                  {new Date(m.time).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </small>
              </span>
              <span className={styles.number}>
                <b>{m.k}</b> {m.k === 1 ? 'kill' : 'kills'}
              </span>
              <span className={styles.number}>
                <b>{scoreOf('kd', m).toFixed(2)}</b> K/D
              </span>
            </button>
            {busy === m.id && <p>Checking with Bungie.net…</p>}
            {failed[m.id] && <p className={styles.failed}>{failed[m.id]}</p>}
          </li>
        ))}
      </ul>
      {(list?.length ?? 0) > show && (
        <button type="button" className={styles.link} onClick={() => setShow(show + rows)}>
          Show older matches
        </button>
      )}
    </div>
  );
}
