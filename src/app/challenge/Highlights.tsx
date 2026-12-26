/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { communityOnline } from 'app/community/client';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Challenge.m.scss';
import { Hub, getHub } from './client';
import { countdown } from './rules';
import { useNow } from './useNow';

/** The slim strip on the Builds page. Shows nothing when nothing is on. */
export default function Highlights() {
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
  if (!hub || (!running && !hub.featured.length)) {
    return null;
  }
  return (
    <div className={styles.strip}>
      {running && (
        <Link to="../challenge" className={styles.banner}>
          <span className={styles.bannerText}>
            <b>{c.title}</b>
            <span>
              Build with {c.items.map((i) => i.name).join(' and ')}.{' '}
              {c.entries ? `${c.entries} ${c.entries === 1 ? 'entry' : 'entries'} so far.` : ''}
            </span>
          </span>
          <span className={styles.left}>Ends in {countdown(c.ends - now)}</span>
        </Link>
      )}
      {hub.featured.length > 0 && (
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
