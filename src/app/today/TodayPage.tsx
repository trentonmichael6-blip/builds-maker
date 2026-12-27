import { DestinyAccount } from 'app/accounts/destiny-account';
import BungieImage from 'app/dim-ui/BungieImage';
import Countdown from 'app/dim-ui/Countdown';
import ErrorBoundary from 'app/dim-ui/ErrorBoundary';
import ExternalLink from 'app/dim-ui/ExternalLink';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import TrackedGoals from 'app/goals/TrackedGoals';
import { t } from 'app/i18next-t';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import {
  allItemsSelector,
  bucketsSelector,
  currentStoreSelector,
  profileMintedSelector,
  profileResponseSelector,
  vendorCurrencyEngramsSelector,
} from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { useD2Definitions } from 'app/manifest/selectors';
import { ActivityModifier } from 'app/progress/ActivityModifier';
import Milestones from 'app/progress/Milestones';
import { getCharacterProgressions } from 'app/progress/selectors';
import { createCollectibleFinder } from 'app/records/collectible-matching';
import { VendorHashes } from 'app/search/d2-known-values';
import { RootState } from 'app/store/types';
import HomeTop from 'app/traffic/HomeTop';
import { usePageTitle } from 'app/utils/hooks';
import { useLoadVendors } from 'app/vendors/hooks';
import { characterVendorItemsSelector, vendorsByCharacterSelector } from 'app/vendors/selectors';
import HowToGet from 'app/wishlist-tab/HowToGet';
import { howToGet } from 'app/wishlist-tab/sources';
import { matchesRoll, ownState, useWishlist, WishlistEntry } from 'app/wishlist-tab/wishlist';
import { DestinyCollectibleState, TierType } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import focusingOutputs from 'data/d2/focusing-item-outputs.json';
import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import {
  armorIsUpgrade,
  characterActivities,
  eventLive,
  farmToday,
  Kind,
  liveActivities,
  LiveActivity,
  nearRankUp,
  nextDailyReset,
  nextWeeklyReset,
  Status,
  vendorOffers,
  weekend,
  weekendStatus,
} from './today';
import * as styles from './TodayPage.m.scss';

const links = [
  ['light.gg', 'https://www.light.gg/', 'Popular rolls and every item in the game'],
  ['Today in Destiny', 'https://www.todayindestiny.com/', 'Vendors, Eververse and lost sectors'],
  [
    "Kyber's Corner",
    'https://kyberscorner.com/destiny2/weekly-reset/',
    'Weekly reset notes and rotations',
  ],
  ['Blueberries.gg', 'https://www.blueberries.gg/', 'Guides and farming tips'],
  ['D2ArmorPicker', 'https://mijago.github.io/D2ArmorPicker/', 'Armor stat combinations'],
];

const HOUR = 3_600_000;
const timeOnly = { hour: 'numeric', minute: '2-digit' } as const;
const armorTypes = 2;

/** One page for what is worth doing right now, built from your own Bungie data. */
export default function TodayPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Today');
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const store = useSelector(currentStoreSelector);
  const allItems = useSelector(allItemsSelector);
  const buckets = useSelector(bucketsSelector);
  const profile = useSelector(profileResponseSelector);
  const minted = useSelector(profileMintedSelector);
  const engrams = useSelector(vendorCurrencyEngramsSelector);
  useLoadVendors(account, store?.id);
  const vendors = useSelector(vendorsByCharacterSelector)[store?.id ?? ''];
  const vendorItems = useSelector((s: RootState) => characterVendorItemsSelector(s, store?.id));
  const [wishlist] = useWishlist();
  const [open, setOpen] = useState<WishlistEntry>();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const sales = vendors?.vendorsResponse?.sales.data;
  const { mine, everyone } = characterActivities(profile, store?.id ?? '');
  const activities = useMemo(
    () => (defs && mine ? liveActivities(defs, mine, everyone) : undefined),
    // `everyone` is rebuilt every render from the same profile as `mine`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defs, mine],
  );
  const offers = useMemo(
    () => (defs ? vendorOffers(defs, sales, focusingOutputs as Record<string, number>) : []),
    [defs, sales],
  );

  if (!loaded || !defs || !store || !profile || !buckets) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const itemName = (h: number) => defs.InventoryItem.getOptional(h)?.displayProperties.name ?? '';
  const trials = mine && eventLive(defs, mine, 'trials');
  const ironBanner = mine && eventLive(defs, mine, 'ironBanner');
  const vendorItem = (hash: number, vendorHash: number) =>
    vendorItems.find((i) => i.hash === hash && i.vendor?.vendorHash === vendorHash);

  const wanted = wishlist.filter(
    (e) =>
      !e.got &&
      defs.InventoryItem.getOptional(e.hash) &&
      ownState(e.hash, e, allItems, itemName) !== 'have',
  );
  const farm = farmToday({
    wanted,
    offers,
    activities: activities ?? [],
    itemName,
    planTitle: (h) => howToGet(defs, h).title,
    rollOnSale: (e, o) => {
      const item = vendorItem(o.hash, o.vendorHash);
      const hasDetails = e.perks?.length ? item?.sockets : e.stats ? item?.stats?.length : item;
      return item && hasDetails ? matchesRoll(item, e, itemName) : undefined;
    },
    events: { trials: Boolean(trials), ironBanner: Boolean(ironBanner) },
  });

  // Times
  const week = weekend(now);
  const xurLive = sales
    ? Object.keys(sales[VendorHashes.Xur]?.saleItems ?? {}).length > 0
    : undefined;
  const weekendText = (status: Status, on: string) =>
    status === 'on' ? on : status === 'off' ? 'Not here yet' : 'Not confirmed by Bungie yet';

  // Featured
  const featured = (activities ?? []).filter(
    (a) =>
      (a.kind === 'Raids' || a.kind === 'Dungeons'
        ? a.challenge
        : a.kind === 'Nightfall' || a.focused) || a.kind === 'Crucible',
  );
  const group = (kind: Kind) =>
    featured
      .filter((a) => a.kind === kind && (kind !== 'Crucible' || a.versions.includes('Matchmade')))
      .sort((a, b) => Number(b.focused) - Number(a.focused) || b.gear.length - a.gear.length);

  // To do
  const bounties = allItems
    .filter((i) => {
      const ends = i.pursuit?.expiration?.expirationDate?.getTime();
      return (
        ends !== undefined &&
        ends > now &&
        ends < now + 24 * HOUR &&
        (i.owner === store.id || i.location.accountWide) &&
        !(i.complete && i.pursuit!.expiration!.suppressExpirationWhenObjectivesComplete)
      );
    })
    .sort(
      (a, b) =>
        a.pursuit!.expiration!.expirationDate.getTime() -
        b.pursuit!.expiration!.expirationDate.getTime(),
    );
  const heldEngrams = engrams.filter((e) => e.quantity > 0);
  const progressions = getCharacterProgressions(profile, store.id);
  const ranks = Object.values(progressions?.progressions ?? {}).filter((p) => {
    const def = defs.Progression.getOptional(p.progressionHash);
    return def?.rankIcon && def.displayProperties.name && nearRankUp(p);
  });

  // Vendor highlights
  const collectibles = profile.profileCollectibles?.data?.collectibles;
  const findCollectible = createCollectibleFinder(defs);
  const missing = (hash: number) => {
    const c = findCollectible(defs.InventoryItem.get(hash))?.hash;
    const state = c === undefined ? undefined : collectibles?.[c]?.state;
    return state !== undefined && (state & DestinyCollectibleState.NotAcquired) !== 0;
  };
  const canJudgeArmor = vendorItems.some(
    (i) => i.bucket.inArmor && i.stats?.some((s) => s.statHash > 0 && s.base > 0),
  );
  const highlights = new Map<number, { why: string; seller: string }>();
  for (const o of offers) {
    if (o.focusing || o.locked || o.permanent || highlights.has(o.hash)) {
      continue;
    }
    const def = defs.InventoryItem.get(o.hash);
    const item = vendorItem(o.hash, o.vendorHash);
    if (def.inventory?.tierType === TierType.Exotic && missing(o.hash)) {
      highlights.set(o.hash, { why: "An exotic you don't have", seller: o.seller });
    } else if (
      def.itemType === armorTypes &&
      item?.stats?.length &&
      (item.classType === store.classType || item.classType === 3)
    ) {
      const stats = (i: typeof item) => ({
        stats: Object.fromEntries(
          (i.stats ?? []).filter((s) => s.statHash > 0).map((s) => [s.statHash, s.base]),
        ),
      });
      const owned = allItems.filter(
        (i) =>
          i.bucket.hash === item.bucket.hash &&
          i.classType === item.classType &&
          (item.isExotic ? i.hash === item.hash : !i.isExotic) &&
          i.stats,
      );
      if (armorIsUpgrade(stats(item), owned.map(stats))) {
        highlights.set(o.hash, {
          why: item.isExotic
            ? 'Better stats than your copy'
            : 'Better than your armor with the same main stat',
          seller: o.seller,
        });
      }
    }
  }

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Today</h1>
      <p className={styles.dim}>
        Live from your Bungie account
        {minted.getTime() > 0 && `, checked ${minted.toLocaleTimeString([], timeOnly)}`}.
      </p>

      <HomeTop />
      <TrackedGoals />

      <section>
        <h2>Farm this today</h2>
        {farm.length > 0 ? (
          <div className={styles.actions}>
            {farm.map((f) => (
              <button type="button" key={f.entry.hash} onClick={() => setOpen(f.entry)}>
                <span className="item">
                  <DefItemIcon alt="" itemDef={defs.InventoryItem.get(f.entry.hash)} />
                </span>
                <span>
                  <b>{f.text}</b>
                  <span>{itemName(f.entry.hash)}</span>
                  <span className={styles.dim}>{f.note}</span>
                </span>
              </button>
            ))}
          </div>
        ) : wanted.length > 0 ? (
          <p>Nothing on your wishlist has a special reason to farm it today.</p>
        ) : (
          <p>Your wishlist is empty or done. Add items to see what to farm here.</p>
        )}
        {wanted.length > farm.length && farm.length > 0 && (
          <p>
            {wanted.length - farm.length} more on your wishlist can be farmed any day.{' '}
            <Link to="../wishlist">Open wishlist</Link>
          </p>
        )}
        {wanted.length === farm.length && !wanted.length && (
          <p>
            <Link to="../wishlist">Open wishlist</Link>
          </p>
        )}
        {!sales && (
          <p className={styles.notice}>
            {vendors?.error
              ? "Bungie didn't send vendor stock, so sales aren't counted here."
              : 'Still loading vendor stock.'}
          </p>
        )}
      </section>

      <section>
        <h2>Timers</h2>
        <div className={styles.timers}>
          <Timer name="Daily reset" at={nextDailyReset(now)} />
          <Timer name="Weekly reset" at={nextWeeklyReset(now)} />
          <Timer
            name="Xûr"
            status={weekendText(weekendStatus(week.open, xurLive), 'Here now')}
            on={weekendStatus(week.open, xurLive) === 'on'}
            before={week.open ? 'Leaves in' : 'Arrives in'}
            at={week.changes}
          />
          <Timer
            name="Trials of Osiris"
            status={weekendText(weekendStatus(week.open, trials), 'Open now').replace(
              'Not here yet',
              'Closed',
            )}
            on={weekendStatus(week.open, trials) === 'on'}
            before={week.open ? 'Weekend ends in' : 'Weekend starts in'}
            at={week.changes}
          />
          {ironBanner && (
            <Timer
              name="Iron Banner"
              status="On now"
              on
              before="Weekly reset in"
              at={nextWeeklyReset(now)}
            />
          )}
        </div>
      </section>

      <section>
        <h2>On now</h2>
        {!activities ? (
          <p>Bungie didn&apos;t send your activity list. Refresh to try again.</p>
        ) : (
          <>
            <ActivityGroup
              title="Focused in the Portal, with bonus gear"
              empty="No bonus gear is listed right now."
              list={group('Other').filter((a) => a.gear.length > 0)}
              onItem={(hash) => setOpen({ hash, added: 0 })}
            />
            <ActivityGroup
              title="Raids with a weekly challenge"
              empty="None left. A raid drops off here once every character has finished it."
              list={group('Raids')}
              onItem={(hash) => setOpen({ hash, added: 0 })}
            />
            <ActivityGroup
              title="Dungeons with a weekly challenge"
              empty="None left. A dungeon drops off here once every character has finished it."
              list={group('Dungeons')}
              onItem={(hash) => setOpen({ hash, added: 0 })}
            />
            <ActivityGroup
              title="Nightfall"
              empty="Bungie doesn't list one right now."
              list={group('Nightfall')}
              onItem={(hash) => setOpen({ hash, added: 0 })}
            />
            <ActivityGroup
              title="Crucible"
              empty="Bungie doesn't list any playlists right now."
              list={group('Crucible')}
              onItem={(hash) => setOpen({ hash, added: 0 })}
            />
          </>
        )}
      </section>

      <section>
        <h2>Your to-do list</h2>
        {bounties.length > 0 && (
          <>
            <h3>Runs out within a day</h3>
            <ul className={styles.rows}>
              {bounties.map((b) => (
                <li key={b.index}>
                  <BungieImage src={b.icon} width={32} height={32} alt="" />
                  <span>{b.name}</span>
                  <Countdown compact endTime={b.pursuit!.expiration!.expirationDate} />
                </li>
              ))}
            </ul>
          </>
        )}
        {ranks.length > 0 && (
          <>
            <h3>Almost ranked up</h3>
            <ul className={styles.rows}>
              {ranks.map((r) => {
                const def = defs.Progression.get(r.progressionHash);
                return (
                  <li key={r.progressionHash}>
                    {def.rankIcon && (
                      <BungieImage src={def.rankIcon} width={32} height={32} alt="" />
                    )}
                    <span>{def.displayProperties.name}</span>
                    <span className={styles.dim}>
                      {(r.nextLevelAt - r.progressToNextLevel).toLocaleString()} to go
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {heldEngrams.length > 0 && (
          <>
            <h3>Engrams to open or focus</h3>
            <ul className={styles.rows}>
              {heldEngrams.map((e) => (
                <li key={e.itemHash}>
                  <BungieImage src={e.displayProperties.icon} width={32} height={32} alt="" />
                  <span>{e.displayProperties.name}</span>
                  <span className={styles.dim}>{e.quantity}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {progressions ? (
          <>
            <h3>Rewards you haven&apos;t claimed</h3>
            <div className={styles.milestones}>
              <ErrorBoundary name="TodayMilestones">
                <Milestones store={store} profileInfo={profile} buckets={buckets} weeklyOnly />
              </ErrorBoundary>
            </div>
          </>
        ) : (
          <p>Bungie didn&apos;t send your weekly challenges. Refresh to try again.</p>
        )}
        <p>
          <Link to="../progress">All progress</Link>
        </p>
      </section>

      <section>
        <h2>Worth a look at vendors</h2>
        {highlights.size > 0 ? (
          <div className={styles.actions}>
            {[...highlights].map(([hash, h]) => (
              <button type="button" key={hash} onClick={() => setOpen({ hash, added: 0 })}>
                <span className="item">
                  <DefItemIcon alt="" itemDef={defs.InventoryItem.get(hash)} />
                </span>
                <span>
                  <b>{itemName(hash)}</b>
                  <span>{h.why}</span>
                  <span className={styles.dim}>{h.seller}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p>
            {sales
              ? canJudgeArmor
                ? 'No missing exotics, and no armor that beats yours.'
                : "No missing exotics. Bungie didn't send armor stats, so armor isn't checked."
              : vendors?.error
                ? "Bungie didn't send vendor stock."
                : 'Still loading vendor stock.'}
          </p>
        )}
        <p>
          <Link to="../vendors">All vendors</Link>
        </p>
      </section>

      <section>
        <h2>Other good sites</h2>
        <ul className={styles.links}>
          {links.map(([name, href, what]) => (
            <li key={href}>
              <ExternalLink href={href}>{name}</ExternalLink>
              <span className={styles.dim}>{what}</span>
            </li>
          ))}
        </ul>
      </section>

      {open && (
        <HowToGet
          key={open.hash}
          account={account}
          hash={open.hash}
          roll={open}
          from={open.from}
          onClose={() => setOpen(undefined)}
        />
      )}
    </div>
  );
}

function Timer({
  name,
  status,
  on,
  before,
  at,
}: {
  name: string;
  status?: string;
  on?: boolean;
  before?: string;
  at: number;
}) {
  const end = useMemo(() => new Date(at), [at]);
  return (
    <div className={clsx(styles.timer, on && styles.on)}>
      <span>{name}</span>
      <strong>{status ?? <Countdown compact endTime={end} />}</strong>
      <span className={styles.dim}>
        {before && (
          <>
            {before} <Countdown compact endTime={end} />,{' '}
          </>
        )}
        {end.toLocaleString([], { weekday: 'short', ...timeOnly })}
      </span>
    </div>
  );
}

function ActivityGroup({
  title,
  list,
  empty,
  onItem,
}: {
  title: string;
  list: LiveActivity[];
  empty: string;
  onItem: (hash: number) => void;
}) {
  const defs = useD2Definitions()!;
  return (
    <>
      <h3>{title}</h3>
      {list.length === 0 && <p className={styles.dim}>{empty}</p>}
      <div className={styles.cards}>
        {list.map((a) => (
          <article key={a.name} className={clsx(styles.card, a.focused && styles.on)}>
            <b className={styles.cardTitle}>
              {a.name}
              {a.detail && `: ${a.detail}`}
            </b>
            {a.focused && a.kind !== 'Other' && (
              <span className={styles.focus}>Focused in the Portal</span>
            )}
            {a.versions.length > 0 && <span className={styles.dim}>{a.versions.join(', ')}</span>}
            {a.gear.map((h) => {
              const def = defs.InventoryItem.get(h);
              return (
                <button type="button" key={h} className={styles.gear} onClick={() => onItem(h)}>
                  <span className="item">
                    <DefItemIcon alt="" itemDef={def} />
                  </span>
                  <span>
                    {def.displayProperties.name}
                    <span className={styles.dim}> {def.itemTypeDisplayName}</span>
                  </span>
                </button>
              );
            })}
            {a.kind !== 'Other' && a.rewards.length > 0 && (
              <span className={styles.dim}>
                Rewards:{' '}
                {[
                  ...new Set(
                    a.rewards.map((h) =>
                      // Drop chance notes like "(Uncommon)" just repeat the same reward
                      defs.InventoryItem.get(h).displayProperties.name.replace(/ \([^)]*\)$/, ''),
                    ),
                  ),
                ].join(', ')}
              </span>
            )}
            {a.kind !== 'Other' && a.modifiers.length > 0 && (
              <details>
                <summary>Modifiers ({a.modifiers.length})</summary>
                {a.modifiers.map((m) => (
                  <ActivityModifier key={m} modifierHash={m} small />
                ))}
              </details>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
