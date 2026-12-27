/* eslint css-modules/no-unused-class: off -- shares the home block's stylesheet */
import { communityOnline } from 'app/community/client';
import ExternalLink from 'app/dim-ui/ExternalLink';
import { EventBus } from 'app/utils/observable';
import clsx from 'clsx';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import * as styles from './Traffic.m.scss';
import { Home, counted, getHome, watchUrl } from './client';
import { shortName } from './links';

/** How many pages on screen have their own button. The bar below steps aside for it. */
let buttons = 0;
const changed = new EventBus<undefined>();
const subscribe = (fn: () => void) => changed.subscribe(fn);
const add = (n: number) => {
  buttons += n;
  changed.next(undefined);
};

/** The one way to YouTube on a page that already shows its own video. Goes right under it. */
export function WatchButton({ id }: { id: string }) {
  useEffect(() => {
    add(1);
    return () => add(-1);
  }, []);
  return (
    <p className={styles.watch} data-print="no" data-chrome>
      <ExternalLink
        className={clsx('dim-button', styles.primary)}
        href={watchUrl(id)}
        {...counted(id)}
      >
        Watch on YouTube
      </ExternalLink>
    </p>
  );
}

/** Pages people read. Never where they write a build, and Builds and Today have it on top. */
const pages =
  /^(?:\/\d+\/d2)?\/(?:builds\/(?!new\/?$)[^/]+|guns(?:\/[^/]+)?|challenge(?:\/[^/]+)?|tested|wheel|ideas|setups|faq|search)\/?$/;

/** The newest video, at the very end of a page, under anything people post or vote with. */
export default function WatchBar() {
  const { pathname } = useLocation();
  const here = communityOnline && pages.test(pathname);
  const own = useSyncExternalStore(subscribe, () => buttons > 0);
  const [home, setHome] = useState<Home>();
  useEffect(() => {
    if (here) {
      // Pages work fine without this
      getHome().then(setHome, () => undefined);
    }
  }, [here]);

  if (!here || own || !home?.latest || !home.owner) {
    return null;
  }
  const { latest, owner } = home;
  return (
    <aside className={styles.bar} data-chrome data-print="no" aria-label="Video">
      <img
        src={`https://i.ytimg.com/vi/${latest.id}/mqdefault.jpg`}
        alt=""
        width={320}
        height={180}
        loading="lazy"
        decoding="async"
      />
      <p>
        <span className={styles.kicker}>
          {latest.pinned ? 'Video from' : 'Latest video from'} {shortName(owner.name)}
        </span>
        <b>{latest.title}</b>
      </p>
      <ExternalLink
        className={clsx('dim-button', styles.primary)}
        href={watchUrl(latest.id)}
        {...counted(latest.id)}
      >
        Watch on YouTube
      </ExternalLink>
    </aside>
  );
}
