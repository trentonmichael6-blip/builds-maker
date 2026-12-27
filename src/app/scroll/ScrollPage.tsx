import { DestinyAccount } from 'app/accounts/destiny-account';
import { VideoFrame } from 'app/community/VideoEmbed';
import VoteBox from 'app/community/VoteBox';
import { communityOnline, listBuilds } from 'app/community/client';
import { buildArt, buildColor } from 'app/community/look';
import { cardItems, toLoadout } from 'app/community/share-loadout';
import { Build, Votes } from 'app/community/types';
import { youtube } from 'app/community/video';
import BungieImage from 'app/dim-ui/BungieImage';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Empty, Problem } from 'app/dim-ui/State';
import { t } from 'app/i18next-t';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { currentStoreSelector } from 'app/inventory/selectors';
import { editLoadout } from 'app/loadout-drawer/loadout-events';
import { useItemDefs } from 'app/sign-in/lite-defs';
import { gearIn, usePageReady } from 'app/sign-in/page-ready';
import { askToSignIn$ } from 'app/sign-in/sign-in';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import * as styles from './Scroll.m.scss';

/** One build per screen. Swipe, scroll or use the arrow keys. */
export default function ScrollPage({ account }: { account?: DestinyAccount }) {
  usePageTitle('Scroll builds');
  const [builds, setBuilds] = useState<Build[]>([]);
  const [more, setMore] = useState(communityOnline);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);
  const defs = usePageReady(account, 'cards', gearIn(builds.slice(0, active + 4)));
  const page = useRef(0);
  const busy = useRef(false);
  const feed = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    try {
      const r = await listBuilds({
        sort: 'popular',
        mode: '',
        classType: '',
        q: '',
        page: page.current,
      });
      page.current++;
      setBuilds((old) => {
        const seen = new Set(old.map((b) => b.id));
        return [...old, ...r.builds.filter((b) => !seen.has(b.id))];
      });
      setMore(r.more);
    } catch (e) {
      setError(errorMessage(e));
      setMore(false);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (more && active >= builds.length - 4) {
      load();
    }
  }, [active, builds.length, load, more]);

  const go = (by: number) => {
    const el = feed.current;
    el?.children[Math.min(builds.length - 1, Math.max(0, active + by))]?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };

  if (!defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  if (!builds.length && !more) {
    return (
      <div className="dim-page">
        <h1>Scroll Builds</h1>
        {error ? (
          <Problem
            onRetry={() => {
              setError('');
              setMore(true);
            }}
          >
            {error}
          </Problem>
        ) : (
          <Empty
            action={
              <Link className="dim-button" to="../builds/new">
                Post a build
              </Link>
            }
          >
            No builds yet. Post the first one.
          </Empty>
        )}
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <h1 className={styles.name}>Scroll Builds</h1>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={feed}
        className={styles.feed}
        role="feed"
        aria-label="Builds"
        // The feed is the page here, so it takes focus for the arrow keys
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          setActive(Math.round(el.scrollTop / el.clientHeight));
        }}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && ['ArrowDown', 'ArrowUp', 'j', 'k'].includes(e.key)) {
            e.preventDefault();
            go(e.key === 'ArrowDown' || e.key === 'j' ? 1 : -1);
          }
        }}
      >
        {builds.map((b, i) => (
          <Slide
            key={b.id}
            build={b}
            near={Math.abs(i - active) < 2}
            active={i === active}
            onVote={(v) => setBuilds((old) => old.map((x) => (x.id === b.id ? { ...x, ...v } : x)))}
          />
        ))}
      </div>
      <div className={styles.arrows}>
        <button type="button" aria-label="Previous build" disabled={!active} onClick={() => go(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 6 22 17H2z" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Next build"
          disabled={active >= builds.length - 1}
          onClick={() => go(1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 18 2 7h20z" />
          </svg>
        </button>
      </div>
      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}

function Slide({
  build,
  near,
  active,
  onVote,
}: {
  build: Build;
  near: boolean;
  active: boolean;
  onVote: (v: Votes) => void;
}) {
  const defs = useItemDefs();
  const store = useSelector(currentStoreSelector);
  const video = youtube(build.video);
  const items = cardItems(defs, build);
  const art = buildArt(defs, build);

  return (
    <article
      className={styles.slide}
      aria-label={build.title}
      style={{ '--build': buildColor(defs, build) } as React.CSSProperties}
    >
      {!video && near && art && (
        <div className={styles.backdrop}>
          <BungieImage
            src={art}
            alt=""
            width={1920}
            height={1080}
            loading="eager"
            fetchPriority={active ? 'high' : 'low'}
          />
        </div>
      )}
      {video && (
        <div className={clsx(styles.video, video.tall && styles.tall)}>
          {/* Coming back to a build shows the picture again */}
          {near && <VideoFrame key={active ? 'here' : 'away'} video={video} title={build.title} />}
        </div>
      )}
      <div className={styles.info}>
        <VoteBox build={build} onChange={onVote} />
        <div className={styles.text}>
          <h2>
            {build.title} <small>{build.version}</small>
          </h2>
          <p>{build.summary}</p>
          <div className={clsx(styles.items, video && styles.small)}>
            {near &&
              items.map((d, i) => (
                <span key={d?.hash ?? i}>
                  <span className="item">
                    {d && <DefItemIcon alt={video ? undefined : ''} itemDef={d} />}
                  </span>
                  {!video && <span>{d?.displayProperties.name}</span>}
                </span>
              ))}
          </div>
          <p className={styles.by}>
            {build.mode}, by <Link to={`../creators/${build.author.id}`}>{build.author.name}</Link>
          </p>
          <div className={styles.buttons}>
            <Link className="dim-button" to={`../builds/${build.id}`}>
              Open build
              {build.comments
                ? ` (${build.comments} comment${build.comments === 1 ? '' : 's'})`
                : ''}
            </Link>
            <button
              type="button"
              className="dim-button"
              onClick={() =>
                store
                  ? editLoadout(
                      toLoadout(build, build.loadout, `${build.title} ${build.version}`),
                      store.id,
                      { fromExternal: true },
                    )
                  : askToSignIn$.next('save and equip builds')
              }
            >
              {store ? 'Save as loadout' : 'Save and equip'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
