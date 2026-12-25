/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import { classNames } from 'app/community/BuildsPage';
import { communityOnline, listBuilds } from 'app/community/client';
import { Build, Mode, modes } from 'app/community/types';
import { errorMessage } from 'app/utils/errors';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './TierList.m.scss';
import { minVotes, rankBuilds } from './community-ranks';
import { tiers } from './scores';
import { tierStyles } from './tier-styles';

/** Enough to fill a tier list without loading every build ever posted */
const maxPages = 4;

/** What everyone thinks, ranked by votes. */
export default function CommunityTiers() {
  const [mode, setMode] = useState<Mode | ''>('');
  const [classType, setClassType] = useState('');
  const [builds, setBuilds] = useState<Build[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!communityOnline) {
      return;
    }
    let canceled = false;
    (async () => {
      const all: Build[] = [];
      for (let page = 0; page < maxPages; page++) {
        const r = await listBuilds({ sort: 'best', mode, classType, q: '', page });
        all.push(...r.builds);
        if (!r.more || canceled) {
          break;
        }
      }
      if (!canceled) {
        // A vote between pages can repeat a build
        setBuilds([...new Map(all.map((b) => [b.id, b])).values()].filter((b) => !b.hidden));
        setError('');
      }
    })().catch((e) => {
      if (!canceled) {
        setBuilds([]);
        setError(errorMessage(e));
      }
    });
    return () => {
      canceled = true;
    };
  }, [mode, classType]);

  if (!communityOnline) {
    return (
      <p>
        Posting and voting aren&apos;t turned on yet, so there is nothing to rank. This fills in
        once people can vote on builds.
      </p>
    );
  }

  const ranked = rankBuilds(builds ?? []);
  const waiting = ranked.get(undefined) ?? [];
  const chip = (b: Build) => (
    <Link
      key={b.id}
      to={`../builds/${b.id}`}
      className={styles.chip}
      title={`${b.up} up, ${b.down} down`}
    >
      {b.title} {b.version}
      <span>{b.up - b.down}</span>
    </Link>
  );
  return (
    <>
      <p>
        Ranked by votes on the <Link to="../builds">Builds page</Link>. A build needs {minVotes}{' '}
        votes to get a tier, and the top tiers need more than that.
      </p>
      <div className={styles.filters}>
        <select
          aria-label="Activity"
          value={mode}
          onChange={(e) => setMode(e.target.value as Mode | '')}
        >
          <option value="">All activities</option>
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select aria-label="Class" value={classType} onChange={(e) => setClassType(e.target.value)}>
          <option value="">All classes</option>
          {[1, 0, 2].map((c) => (
            <option key={c} value={c}>
              {classNames[c]}
            </option>
          ))}
        </select>
      </div>
      {error && <p>{error}</p>}
      {!builds && <p>Loading builds…</p>}
      <div className={styles.tiers}>
        {tiers.map(({ name }) => (
          <div key={name} className={styles.tier}>
            <b className={tierStyles[name]}>{name}</b>
            <div>{ranked.get(name)?.map(chip)}</div>
          </div>
        ))}
      </div>
      <h2>Not enough votes yet</h2>
      <div className={styles.unranked}>
        {waiting.length
          ? waiting.map(chip)
          : builds && !error && <p>No builds waiting for votes.</p>}
      </div>
    </>
  );
}
