/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import Highlights from 'app/challenge/Highlights';
import { Marks } from 'app/challenge/Marks';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { useD2Definitions } from 'app/manifest/selectors';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import { usePageReady } from 'app/sign-in/page-ready';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import { TierType } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Community.m.scss';
import VoteBox from './VoteBox';
import { communityOnline, listBuilds, starterBuilds, useDrafts, useSession } from './client';
import { armorBuckets, bucketOf, weaponBuckets } from './share-loadout';
import { Build, Mode, Sort, Votes, modes } from './types';
import { youtube } from './video';

export const classNames = ['Titan', 'Hunter', 'Warlock', 'Any class'];
const sorts: { key: Sort; name: string }[] = [
  { key: 'popular', name: 'Popular' },
  { key: 'best', name: 'Best' },
  { key: 'fun', name: 'Most fun' },
  { key: 'new', name: 'New' },
];

export default function BuildsPage({ account }: { account?: DestinyAccount }) {
  usePageTitle('Builds');
  const defs = usePageReady(account);
  const session = useSession();
  const [drafts] = useDrafts();
  const [tab, setTab] = useState<'all' | 'following' | 'mine'>('all');
  const [sort, setSort] = useState<Sort>('popular');
  const [mode, setMode] = useState<Mode | ''>('');
  const [classType, setClassType] = useState('');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ builds: Build[]; more: boolean }>();
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const signedIn = Boolean(session);
  const author = tab === 'mine' ? session?.user.id : undefined;
  useEffect(() => {
    if (!communityOnline || (tab === 'mine' && !author) || (tab === 'following' && !signedIn)) {
      setData({ builds: [], more: false });
      return;
    }
    let canceled = false;
    setError('');
    listBuilds({ sort, mode, classType, q, page, author, following: tab === 'following' })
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
  }, [sort, mode, classType, q, page, author, tab, signedIn]);

  if (!defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const itemNames = (b: Build) =>
    b.loadout.equipped
      .map((i) => defs.InventoryItem.getOptional(i.hash)?.displayProperties.name)
      .join(' ');
  const local = (tab === 'mine' ? drafts : tab === 'all' ? starterBuilds : []).filter(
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
  const onVote = (id: string) => (v: Votes) =>
    setData((d) => d && { ...d, builds: d.builds.map((b) => (b.id === id ? { ...b, ...v } : b)) });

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
          <Link className="dim-button" to="../scroll">
            Scroll builds
          </Link>
          <Link className={clsx('dim-button', styles.primary)} to="new">
            Post a build
          </Link>
        </div>
      </div>
      {!account && (
        <p className={styles.welcome}>
          Destiny 2 builds from other players. Sign in to see what you already own, save a build and
          equip it on your character. <SignInLink>Sign in with Bungie</SignInLink>
        </p>
      )}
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
      {!communityOnline && (
        <p className={styles.notice}>
          Posting, votes and comments open when the community server is turned on. Until then,
          builds you make are saved as drafts in this browser.
        </p>
      )}
      {error && <p className={styles.notice}>{error}</p>}
      {!data && <p>Loading builds…</p>}
      <div className={styles.list}>
        {[...(data?.builds ?? []), ...local].map((b) => (
          <BuildCard key={b.id} build={b} onVote={onVote(b.id)} />
        ))}
      </div>
      {data && !error && data.builds.length + local.length === 0 && (
        <p>
          {tab === 'mine'
            ? "You haven't made a build yet."
            : tab === 'following'
              ? 'Nothing here yet. Open a build and follow the person who made it.'
              : 'No builds match. Clear a filter, or post the first one.'}
        </p>
      )}
      {data?.more && (
        <button type="button" className="dim-button" onClick={() => setPage(page + 1)}>
          Show more
        </button>
      )}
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

export function BuildCard({ build: b, onVote }: { build: Build; onVote: (v: Votes) => void }) {
  const defs = useD2Definitions()!;
  const icons = [...weaponBuckets, ...armorBuckets]
    .map((bucket) => b.loadout.equipped.find((i) => bucketOf(defs, i.hash) === bucket))
    .filter((i) => i !== undefined)
    .map((i) => defs.InventoryItem.get(i.hash))
    .filter((d) => d.itemType === 3 || d.inventory?.tierType === TierType.Exotic);
  return (
    <article className={styles.card}>
      <VoteBox build={b} onChange={onVote} />
      <Link to={`../builds/${b.id}`} className={styles.cardMain}>
        <h2>
          {b.title} <span className={styles.dim}>{b.version}</span>
          {b.hidden && <span className={styles.need}> Hidden</span>}
        </h2>
        <p>{b.summary}</p>
        <span className={styles.tags}>
          {[b.mode, classNames[b.classType], ...b.tags].map((x) => (
            <span key={x}>{x}</span>
          ))}
          <Marks build={b} />
          {youtube(b.video) && <span className={styles.wishTag}>Video</span>}
          {b.wishlist && <span className={styles.wishTag}>Has a wishlist version</span>}
        </span>
        <span className={styles.dim}>
          by {b.author.name}
          {!b.starter && !b.draft && `, ${b.comments} comment${b.comments === 1 ? '' : 's'}`}
        </span>
      </Link>
      <div className={styles.cardIcons}>
        {icons.map((d) => (
          <div className="item" key={d.hash} title={d.displayProperties.name}>
            <DefItemIcon itemDef={d} />
          </div>
        ))}
      </div>
    </article>
  );
}
