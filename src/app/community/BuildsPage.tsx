/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import WornTitle from 'app/badges/WornTitle';
import Highlights from 'app/challenge/Highlights';
import { Marks } from 'app/challenge/Marks';
import BungieImage from 'app/dim-ui/BungieImage';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { allItemsSelector } from 'app/inventory/selectors';
import StartLink from 'app/learn/StartLink';
import { shortStats } from 'app/results/stats';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import { useItemDefs } from 'app/sign-in/lite-defs';
import { gearIn, usePageReady } from 'app/sign-in/page-ready';
import HomeTop from 'app/traffic/HomeTop';
import { getHome } from 'app/traffic/client';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useSearchParams } from 'react-router';
import * as styles from './Community.m.scss';
import OwnMeter from './OwnMeter';
import VoteBox from './VoteBox';
import { communityOnline, listBuilds, signedOut, useDrafts, useSession } from './client';
import { isFirstVisit, notFirstAnymore } from './first-visit';
import { buildArt, buildColor, owned } from './look';
import { cardItems } from './share-loadout';
import { Build, Mode, Sort, Votes, modes } from './types';
import { youtube } from './video';

export const classNames = ['Titan', 'Hunter', 'Warlock', 'Any class'];
const sorts: { key: Sort; name: string }[] = [
  { key: 'popular', name: 'Popular' },
  { key: 'best', name: 'Best' },
  { key: 'fun', name: 'Most fun' },
  { key: 'results', name: 'Winning' },
  { key: 'new', name: 'New' },
];

const plainList = {
  sort: 'popular',
  mode: '',
  classType: '',
  q: '',
  page: 0,
  beginner: false,
} as const;
const isPlain = (l: { [K in keyof typeof plainList]: unknown }) =>
  (Object.keys(plainList) as (keyof typeof plainList)[]).every((k) => l[k] === plainList[k]);

/** Someone new gets a few builds to begin with, then a button for the rest */
const firstFew = 6;
/** How long someone new waits for the video before the builds take its place */
const waitForVideo = 1200;

// Someone new is waiting on these two, so ask while the rest of the site is still starting
let early: ReturnType<typeof listBuilds> | undefined;
if (communityOnline && signedOut() && /^(?:builds\/?)?$/.test(pathAfter($PUBLIC_PATH))) {
  if (!window.location.search) {
    early = listBuilds({ ...plainList, author: undefined, following: false });
    early.catch(() => undefined); // the page shows any error when it gets there
  }
  getHome().catch(() => undefined);
}
function pathAfter(base: string) {
  const { pathname } = window.location;
  return pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
}

export default function BuildsPage({ account }: { account?: DestinyAccount }) {
  usePageTitle('Builds');
  const session = useSession();
  const [drafts] = useDrafts();
  const [tab, setTab] = useState<'all' | 'following' | 'mine'>('all');
  const [sort, setSort] = useState<Sort>('popular');
  const [mode, setMode] = useState<Mode | ''>('');
  const [classType, setClassType] = useState('');
  const [params] = useSearchParams();
  const [typed, setTyped] = useState(params.get('q') ?? '');
  const [q, setQ] = useState(typed);
  const [ready, setReady] = useState(false);
  const [beginner, setBeginner] = useState(params.has('beginner'));
  const have = useOwned();
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ builds: Build[]; more: boolean }>();
  const [error, setError] = useState('');
  const [newHere] = useState(() => !account && isFirstVisit());
  const first = newHere && !account;
  const [looking, setLooking] = useState(Boolean(typed) || beginner);
  const [all, setAll] = useState(false);
  // The builds wait for it a moment, so they never get pushed down. If it's late it goes below.
  const [video, setVideo] = useState<'wait' | 'top' | 'late' | 'none'>(
    communityOnline ? 'wait' : 'none',
  );
  const defs = usePageReady(account, 'cards', gearIn(data?.builds ?? []));

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const known = Boolean(account ?? session);
  useEffect(() => {
    if (known) {
      notFirstAnymore();
    }
  }, [known]);
  useEffect(() => {
    if (!first || !communityOnline) {
      return;
    }
    const none = () => setVideo((v) => (v === 'wait' ? 'none' : v));
    const timer = setTimeout(none, waitForVideo);
    getHome().then((h) => {
      if (h.owner && h.latest) {
        setVideo((v) => (v === 'wait' ? 'top' : 'late'));
      } else {
        none();
      }
    }, none);
    return () => clearTimeout(timer);
  }, [first]);

  const signedIn = Boolean(session);
  const author = tab === 'mine' ? session?.user.id : undefined;
  useEffect(() => {
    if (!communityOnline || (tab === 'mine' && !author) || (tab === 'following' && !signedIn)) {
      setData({ builds: [], more: false });
      return;
    }
    let canceled = false;
    setError('');
    const query = {
      sort,
      mode,
      classType,
      q,
      page,
      author,
      following: tab === 'following',
      beginner,
    };
    const plainQuery = !author && !query.following && isPlain(query);
    const asked = plainQuery && !signedIn ? early : undefined;
    early = undefined;
    (asked ?? listBuilds(query))
      .then((d) => {
        if (!canceled) {
          setData((old) =>
            page && old ? { builds: [...old.builds, ...d.builds], more: d.more } : d,
          );
        }
      })
      .catch((e) => {
        if (!canceled) {
          setError(errorMessage(e));
          setData((old) => old ?? { builds: [], more: false });
        }
      });
    return () => {
      canceled = true;
    };
  }, [sort, mode, classType, q, page, author, tab, signedIn, beginner]);

  if (!defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const itemNames = (b: Build) =>
    b.loadout.equipped
      .map((i) => defs.InventoryItem.getOptional(i.hash)?.displayProperties.name)
      .join(' ');
  const local = (tab === 'mine' ? drafts : []).filter(
    (b) =>
      (!mode || b.mode === mode) &&
      (!classType || b.classType === 3 || String(b.classType) === classType) &&
      q
        .toLowerCase()
        .split(/\s+/)
        .every((w) => `${b.title} ${b.tags.join(' ')} ${itemNames(b)}`.toLowerCase().includes(w)),
  );
  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(0);
    };
  const canMake = (b: Build) => {
    const o = have && owned(defs, b, have);
    return !o || o.have === o.of;
  };
  const shown = (data ? [...data.builds, ...local] : []).filter((b) => !ready || canMake(b));
  // One big build up top, unless someone is looking for something
  const plain = tab === 'all' && !mode && !classType && !q && !ready && !beginner;
  const onVote = (id: string) => (v: Votes) =>
    setData((d) => d && { ...d, builds: d.builds.map((b) => (b.id === id ? { ...b, ...v } : b)) });

  const filters = (
    <div className={styles.filters}>
      <input
        type="search"
        aria-label="Search builds"
        placeholder="Search a build, gun, exotic or tag"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      <select
        aria-label="Activity"
        value={mode}
        onChange={(e) => change(setMode)(e.target.value as Mode | '')}
      >
        <option value="">All activities</option>
        {modes.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <select
        aria-label="Class"
        value={classType}
        onChange={(e) => change(setClassType)(e.target.value)}
      >
        <option value="">All classes</option>
        {[1, 0, 2].map((c) => (
          <option key={c} value={c}>
            {classNames[c]}
          </option>
        ))}
      </select>
      <Toggle on={beginner} onClick={() => change(setBeginner)(!beginner)}>
        Beginner friendly
      </Toggle>
      {have && (
        <Toggle on={ready} onClick={() => setReady(!ready)}>
          I have all of it
        </Toggle>
      )}
      {communityOnline && (
        <div className={styles.row} role="group" aria-label="Sort">
          {sorts.map((s) => (
            <Toggle key={s.key} on={sort === s.key} onClick={() => change(setSort)(s.key)}>
              {s.name}
            </Toggle>
          ))}
        </div>
      )}
    </div>
  );
  const few = first && plain && !all;
  const list = (
    <>
      {!communityOnline && (
        <p className={styles.notice}>
          Posting, votes and comments open when the community server is turned on. Until then,
          builds you make are saved as drafts in this browser.
        </p>
      )}
      {error && <p className={styles.notice}>{error}</p>}
      {!data && <p>Loading builds…</p>}
      <div className={styles.list}>
        {(few ? shown.slice(0, firstFew) : shown).map((b, i) => (
          <BuildCard key={b.id} build={b} lead={plain && i === 0} onVote={onVote(b.id)} />
        ))}
      </div>
      {data && !error && shown.length === 0 && (
        <p>
          {tab === 'mine'
            ? "You haven't made a build yet."
            : tab === 'following'
              ? 'Nothing here yet. Open a build and follow the person who made it.'
              : mode || classType || q || ready
                ? 'No builds match. Clear a filter, or post the first one.'
                : 'No builds yet. Post the first one.'}
        </p>
      )}
      {(data?.more || (few && shown.length > firstFew)) && (
        <button
          type="button"
          className="dim-button"
          onClick={() => (few && shown.length > firstFew ? setAll(true) : setPage(page + 1))}
        >
          Show more
        </button>
      )}
    </>
  );
  const links = (
    <>
      <Link className="dim-button" to="../guns">
        Guns
      </Link>
      <Link className="dim-button" to="../scroll">
        Scroll builds
      </Link>
      <Link className={clsx('dim-button', !first && styles.primary)} to="new">
        Post a build
      </Link>
    </>
  );

  if (first) {
    const whatItIs = (
      <h1 className={styles.whatItIs}>
        Destiny 2 builds from real players, with real match results.
      </h1>
    );
    if (video === 'wait') {
      // Usually a blink. The rest then shows up in its place, and nothing moves after that.
      return <div className={clsx('dim-page', styles.page)}>{whatItIs}</div>;
    }
    const stopLooking = () => {
      setLooking(false);
      change(setBeginner)(false);
      setTyped('');
      change(setMode)('');
      change(setClassType)('');
      change(setSort)('popular');
    };
    return (
      <div className={clsx('dim-page', styles.page)}>
        {whatItIs}
        <StartLink />
        {video === 'top' && <HomeTop only="video" />}
        <div className={styles.titleRow}>
          <h2>{plain ? 'Top builds' : 'Builds'}</h2>
          <button
            type="button"
            className={clsx('dim-button', { selected: looking })}
            aria-expanded={looking}
            onClick={looking ? stopLooking : () => setLooking(true)}
          >
            Search and filter
          </button>
        </div>
        {looking && filters}
        {data ? list : <div className={clsx(styles.card, styles.lead)} aria-busy="true" />}
        {data && video === 'late' && (
          <section>
            <HomeTop only="video" />
          </section>
        )}
        <section hidden={!data}>
          <h2>More to look at</h2>
          <div className={styles.row}>{links}</div>
          <Highlights />
        </section>
        <p className={styles.quiet} hidden={!data}>
          Play Destiny 2? <SignInLink className={styles.quietLink}>Sign in with Bungie</SignInLink>{' '}
          to see what you already own, save a build and equip it on your character.
        </p>
      </div>
    );
  }

  return (
    <div className={clsx('dim-page', styles.page)}>
      <div className={styles.titleRow}>
        <h1>Builds</h1>
        <div className={styles.row}>
          {account && session && (
            <Link className="dim-button" to={`../creators/${session.user.id}`}>
              My page
            </Link>
          )}
          {links}
        </div>
      </div>
      {!account && (
        <p className={styles.welcome}>
          Destiny 2 builds from other players. Sign in to see what you already own, save a build and
          equip it on your character. <SignInLink>Sign in with Bungie</SignInLink>
        </p>
      )}
      <StartLink />
      <HomeTop />
      <Highlights />
      {account && (
        <div className={styles.row} role="group" aria-label="Whose builds">
          <Toggle on={tab === 'all'} onClick={() => change(setTab)('all')}>
            Everyone
          </Toggle>
          {communityOnline && (
            <Toggle on={tab === 'following'} onClick={() => change(setTab)('following')}>
              Following
            </Toggle>
          )}
          <Toggle on={tab === 'mine'} onClick={() => change(setTab)('mine')}>
            My builds{drafts.length ? ` (${drafts.length})` : ''}
          </Toggle>
        </div>
      )}
      {filters}
      {list}
    </div>
  );
}

function Toggle({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={clsx('dim-button', { selected: on })}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** The hashes of everything you own, or undefined when nobody is signed in. */
export function useOwned() {
  const allItems = useSelector(allItemsSelector);
  return useMemo(
    () => (allItems.length ? new Set(allItems.map((i) => i.hash)) : undefined),
    [allItems],
  );
}

export function BuildCard({
  build: b,
  onVote,
  lead,
}: {
  build: Build;
  onVote: (v: Votes) => void;
  /** The big one at the top of the list */
  lead?: boolean;
}) {
  const defs = useItemDefs();
  const have = useOwned();
  const icons = cardItems(defs, b);
  const art = buildArt(defs, b);
  return (
    <article
      className={clsx(styles.card, lead && styles.lead)}
      style={{ '--build': buildColor(defs, b) } as React.CSSProperties}
    >
      <div className={styles.art}>
        {art && (
          <BungieImage
            src={art}
            alt=""
            width={1920}
            height={1080}
            loading={lead ? 'eager' : 'lazy'}
            fetchPriority={lead ? 'high' : 'auto'}
            decoding="async"
          />
        )}
      </div>
      <div className={styles.cardVotes}>
        <VoteBox build={b} onChange={onVote} />
      </div>
      <div className={styles.cardMain}>
        <span className={styles.kicker}>
          {b.mode === 'Any' ? 'Any activity' : b.mode}, {classNames[b.classType]}
        </span>
        <h2>
          <Link to={`../builds/${b.id}`}>
            {b.title} <span className={styles.version}>{b.version}</span>
          </Link>
          {b.hidden && <span className={styles.need}> Hidden</span>}
        </h2>
        <p>{b.summary}</p>
        <span className={styles.tags}>
          {b.tags.slice(0, lead ? 8 : 4).map((x) => (
            <span key={x}>{x}</span>
          ))}
          <Marks build={b} />
          {youtube(b.video) && <span className={styles.wishTag}>Video</span>}
          {b.wishlist && <span className={styles.wishTag}>Wishlist version</span>}
        </span>
        <div className={styles.cardIcons}>
          {icons.map((d, i) => (
            <div className="item" key={d?.hash ?? i} title={d?.displayProperties.name}>
              {d && <DefItemIcon itemDef={d} />}
            </div>
          ))}
        </div>
        {shortStats(b) && <span className={styles.record}>{shortStats(b)}</span>}
        <span className={styles.cardFoot}>
          <span>
            by {b.author.name} <WornTitle title={b.author.title} />
            {!b.draft && `, ${b.comments} comment${b.comments === 1 ? '' : 's'}`}
          </span>
          {have && <OwnMeter {...owned(defs, b, have)} />}
        </span>
      </div>
    </article>
  );
}
