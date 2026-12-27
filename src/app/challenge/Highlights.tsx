/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { communityOnline } from 'app/community/client';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Challenge.m.scss';
import { Hub, getHub } from './client';
import { countdown } from './rules';
import { useNow } from './useNow';

/** The slim strip on the Builds page and the wheel. Shows nothing when nothing is on. */
export default function Highlights({
  only,
}: {
  /** Leaves out the featured builds */
  only?: 'week';
}) {
  const [hub, setHub] = useState<Hub>();
  const now = useNow();
  useEffect(() => {
    if (communityOnline) {
      // The page works fine without this strip
      getHub().then(setHub, () => undefined);
    }
  }, []);
  const c = hub?.challenge;
  const running = c && c.ends > now;
  if (!hub || (!running && (only || !hub.featured.length) && !hub.last)) {
    return null;
  }
  return (
    <div className={styles.strip}>
      {running && (
        <Link to="../challenge" className={styles.banner}>
          <span className={styles.bannerText}>
            <b>This week: {c.title}</b>
            <span>
              {c.entries
                ? `Vote on ${c.entries === 1 ? 'the first build' : `${c.entries} builds`}, or enter yours.`
                : `Be the first to enter a build with ${c.items.map((i) => i.name).join(' and ')}.`}
            </span>
          </span>
          <span className={styles.left}>Ends in {countdown(c.ends - now)}</span>
        </Link>
      )}
      {hub.last && (
        <Link to={`../challenge/${hub.last.id}`} className={clsx(styles.banner, styles.lastBanner)}>
          <span className={styles.bannerText}>
            <b>{hub.last.title}</b>
            <span>The votes are in.</span>
          </span>
          <span className={styles.left}>
            {hub.last.placed > 1 ? `See the top ${hub.last.placed}` : 'See the results'}
          </span>
        </Link>
      )}
      {!only && hub.featured.length > 0 && (
        <p className={styles.featured}>
          <span>Featured</span>
          {hub.featured.map((f) => (
            <Link key={f.id} to={`../builds/${f.id}`}>
              {f.title} by {f.name}
            </Link>
          ))}
        </p>
      )}
    </div>
  );
}
