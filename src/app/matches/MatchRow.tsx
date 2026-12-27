/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import BungieImage from 'app/dim-ui/BungieImage';
import { useD2Definitions } from 'app/manifest/selectors';
import { reportPlayer$ } from 'app/report-player/open';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import * as styles from './Matches.m.scss';
import { loadWeapons } from './api';
import { Match, MatchNote, TrackedBuild, WeaponKills } from './match-stats';

const feelings = ['', 'Bad', 'Meh', 'Okay', 'Good', 'Great'];

export default function MatchRow({
  match: m,
  membershipId,
  builds,
  buildId,
  note,
  autoLoad,
  onChange,
}: {
  match: Match;
  membershipId: string;
  builds: TrackedBuild[];
  buildId?: string;
  note?: MatchNote;
  /** Fetch the weapons right away instead of when asked */
  autoLoad: boolean;
  onChange: (change: MatchNote) => void;
}) {
  const defs = useD2Definitions()!;
  const [asked, setAsked] = useState(false);
  const [weapons, setWeapons] = useState<WeaponKills[] | 'failed'>();
  const want = autoLoad || asked;
  useEffect(() => {
    if (!want) {
      return;
    }
    let canceled = false;
    loadWeapons(m.id, membershipId)
      .then((w) => !canceled && setWeapons(w))
      .catch(() => !canceled && setWeapons('failed'));
    return () => {
      canceled = true;
    };
  }, [want, m.id, membershipId]);

  const activity = defs.Activity.getOptional(m.map);
  const map = activity?.originalDisplayProperties?.name || activity?.displayProperties.name;
  const mode = Object.values(defs.ActivityMode.getAll()).find(
    (d) => (d.modeType as number) === m.mode,
  )?.displayProperties.name;
  const good = m.won ?? m.finished;
  const result =
    m.won === undefined ? (m.finished ? 'Finished' : 'Left early') : m.won ? 'Win' : 'Loss';

  return (
    <article className={clsx(styles.match, good ? styles.win : styles.loss)}>
      <div>
        <b>{result}</b>
        <span className={styles.dim}>{mode || 'Unknown mode'}</span>
      </div>
      <div>
        <b>{map || 'Unknown map'}</b>
        <time className={styles.dim} dateTime={new Date(m.time).toISOString()}>
          {new Date(m.time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </div>
      <div>
        <b>{(m.k / Math.max(m.d, 1)).toFixed(2)} K/D</b>
        <span className={styles.dim}>
          {m.k} kills, {m.d} deaths, {m.a} assists
        </span>
      </div>
      <div className={styles.weapons}>
        {!want && (
          <button type="button" className={styles.linkButton} onClick={() => setAsked(true)}>
            Show weapons
          </button>
        )}
        {want && !weapons && <span className={styles.dim}>Loading weapons…</span>}
        {weapons === 'failed' && <span className={styles.dim}>Weapons didn&apos;t load</span>}
        {Array.isArray(weapons) &&
          (weapons.length ? (
            weapons.slice(0, 4).map((w) => {
              const d = defs.InventoryItem.getOptional(w.hash)?.displayProperties;
              return (
                <span key={w.hash}>
                  {d?.hasIcon && <BungieImage src={d.icon} width={24} height={24} alt="" />}
                  {d?.name ?? 'Unknown weapon'} <b>{w.kills}</b>
                </span>
              );
            })
          ) : (
            <span className={styles.dim}>No weapon kills</span>
          ))}
      </div>
      <div className={styles.notes}>
        <select
          aria-label="Build for this match"
          value={buildId ?? ''}
          onChange={(e) => onChange({ build: e.target.value })}
        >
          <option value="">No build</option>
          {builds.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} {b.version}
            </option>
          ))}
        </select>
        <select
          aria-label="How it felt"
          value={note?.feel ?? ''}
          onChange={(e) => onChange({ feel: parseInt(e.target.value, 10) || undefined })}
        >
          <option value="">How did it feel?</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} {feelings[n]}
            </option>
          ))}
        </select>
        <input
          aria-label="Note"
          placeholder="Add a note"
          maxLength={200}
          defaultValue={note?.note ?? ''}
          onBlur={(e) =>
            e.target.value !== (note?.note ?? '') && onChange({ note: e.target.value })
          }
        />
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => reportPlayer$.next({ match: m.id })}
        >
          Report in-game player
        </button>
      </div>
    </article>
  );
}
