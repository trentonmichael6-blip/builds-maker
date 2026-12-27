/* eslint css-modules/no-unused-class: off -- the badge parts share one stylesheet */
import { noop } from 'app/utils/functions';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import BadgeArt from './BadgeArt';
import * as styles from './Badges.m.scss';
import { ShownBadge, getBadgesOf } from './client';

/** The badges someone shows on their page. */
export default function PageBadges({ person, mine }: { person: string; mine: boolean }) {
  const [shown, setShown] = useState<ShownBadge[]>([]);
  useEffect(() => {
    let canceled = false;
    setShown([]);
    // The page is fine without them
    getBadgesOf(person).then((r) => !canceled && setShown(r.shown), noop);
    return () => {
      canceled = true;
    };
  }, [person]);
  return (
    <>
      {shown.length > 0 && (
        <ul className={styles.shown} aria-label="Badges">
          {shown.map((b) => (
            <li key={b.id} title={b.how}>
              <BadgeArt id={b.id} size={36} />
              {b.name}
            </li>
          ))}
        </ul>
      )}
      {mine && (
        <p>
          <Link to="../badges">My titles and badges</Link>
        </p>
      )}
    </>
  );
}
