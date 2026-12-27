/* eslint css-modules/no-unused-class: off -- verdict colors are looked up by name */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { Piece, beats, findBeaten, isSimilar, total } from 'app/armor-picker/compare';
import { isComparable, toPiece, whyProtected } from 'app/armor-picker/pieces';
import { useDrafts } from 'app/community/client';
import { Build } from 'app/community/types';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Empty } from 'app/dim-ui/State';
import { t } from 'app/i18next-t';
import ConnectedInventoryItem from 'app/inventory/ConnectedInventoryItem';
import ItemPopupTrigger from 'app/inventory/ItemPopupTrigger';
import { setTag } from 'app/inventory/actions';
import { TagValue } from 'app/inventory/dim-item-info';
import { DimItem } from 'app/inventory/item-types';
import { allItemsSelector, getTagSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { LoadoutsByItem, loadoutsByItemSelector } from 'app/loadout/selectors';
import { useD2Definitions } from 'app/manifest/selectors';
import { useMyPosts } from 'app/post/my-posts';
import { acquisitionRecencyComparator } from 'app/shell/item-comparators';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { usePageTitle } from 'app/utils/hooks';
import { isKillTrackerSocket } from 'app/utils/item-utils';
import { getSocketsByIndexes, getWeaponSockets } from 'app/utils/socket-utils';
import { WishlistEntry, matchesRoll, useWishlist } from 'app/wishlist-tab/wishlist';
import { wishListFunctionSelector, wishListsByHashSelector } from 'app/wishlists/selectors';
import { WishListRoll } from 'app/wishlists/types';
import { InventoryWishListRoll } from 'app/wishlists/wishlists';
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import * as styles from './DropsPage.m.scss';
import {
  DropFacts,
  Verdict,
  judge,
  likedPerks,
  sameOrBetterPerks,
  strongerPiece,
  verdictNames,
} from './verdict';

const PAGE = 30;
/** How far back "new" goes. Older items belong in the Organizer. */
const RECENT = 150;

function perkColumns(item: DimItem) {
  const category = item.sockets && getWeaponSockets(item, {})?.perks;
  return category
    ? getSocketsByIndexes(item.sockets!, category.socketIndexes)
        .filter((s) => !isKillTrackerSocket(s))
        .map((s) => s.plugOptions.map((p) => p.plugDef.displayProperties.name))
    : [];
}

/** The two columns that define a weapon roll, by perk name. */
function mainPerks(item: DimItem) {
  const sockets = item.sockets && getWeaponSockets(item, {})?.perks;
  return sockets
    ? getSocketsByIndexes(item.sockets!, sockets.socketIndexes)
        .filter((s) => s.plugged?.plugDef.plug.plugCategoryIdentifier === 'frames')
        .map((s) => s.plugOptions.map((p) => p.plugDef.displayProperties.name))
        .slice(-2)
    : [];
}

export default function DropsPage({ account }: { account: DestinyAccount }) {
  usePageTitle('New Drops');
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const allItems = useSelector(allItemsSelector);
  const getTag = useSelector(getTagSelector);
  const loadouts = useSelector(loadoutsByItemSelector);
  const communityRoll = useSelector(wishListFunctionSelector);
  const communityLists = useSelector(wishListsByHashSelector);
  const dispatch = useThunkDispatch();
  const [wishlist] = useWishlist();
  const [drafts] = useDrafts();
  const { posts } = useMyPosts();
  const [only, setOnly] = useState<Verdict>();
  const [show, setShow] = useState(PAGE);

  const drops = useMemo(() => {
    if (!defs) {
      return [];
    }
    const perkName = (h: number) => defs.InventoryItem.getOptional(h)?.displayProperties.name ?? '';
    return judgeAll({
      items: allItems,
      getTag,
      loadouts,
      wishlist,
      builds: [...drafts, ...posts],
      communityRoll,
      communityLists,
      perkName,
    });
  }, [defs, allItems, getTag, loadouts, wishlist, drafts, posts, communityRoll, communityLists]);

  if (!loaded || !defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const counts = Map.groupBy(drops, (d) => d.verdict);
  const shown = only ? (counts.get(only) ?? []) : drops;

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>New Drops</h1>
      <p>
        Your newest gear, checked against your loadouts, builds and wishlist. Nothing here deletes
        anything.
      </p>
      <div className={styles.row} role="group" aria-label="Show">
        <button
          type="button"
          aria-pressed={!only}
          className={clsx('dim-button', { selected: !only })}
          onClick={() => setOnly(undefined)}
        >
          All ({drops.length})
        </button>
        {(Object.keys(verdictNames) as Verdict[]).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={only === v}
            disabled={!counts.has(v)}
            className={clsx('dim-button', { selected: only === v })}
            onClick={() => {
              setOnly(v);
              setShow(PAGE);
            }}
          >
            {verdictNames[v]} ({counts.get(v)?.length ?? 0})
          </button>
        ))}
      </div>
      {!shown.length && <Empty>Nothing here right now.</Empty>}
      <div className={styles.list}>
        {shown.slice(0, show).map(({ item, verdict, label, reason }) => {
          const tag = getTag(item);
          return (
            <article key={item.id} className={styles.drop}>
              <ItemPopupTrigger item={item}>
                {(ref, onClick) => (
                  <ConnectedInventoryItem item={item} ref={ref} onClick={onClick} />
                )}
              </ItemPopupTrigger>
              <div className={styles.text}>
                <b>{item.name}</b>
                <span className={styles.dim}>
                  {item.typeName}
                  {item.tier > 0 && `, tier ${item.tier}`}
                </span>
                <span>
                  <b className={styles[verdict]}>{label}.</b> {reason}
                </span>
              </div>
              <div className={styles.row}>
                {(['keep', 'junk'] as const).map((tagName) => (
                  <button
                    key={tagName}
                    type="button"
                    aria-pressed={tag === tagName}
                    className={clsx('dim-button', { selected: tag === tagName })}
                    onClick={() => dispatch(setTag(item, tag === tagName ? 'clear' : tagName))}
                  >
                    {tagName === 'keep' ? 'Tag keep' : 'Tag junk'}
                  </button>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      {shown.length > show && (
        <button type="button" className="dim-button" onClick={() => setShow(show + PAGE)}>
          Show more
        </button>
      )}
    </div>
  );
}

function judgeAll({
  items,
  getTag,
  loadouts,
  wishlist,
  builds,
  communityRoll,
  communityLists,
  perkName,
}: {
  items: DimItem[];
  getTag: (item: DimItem) => TagValue | undefined;
  loadouts: LoadoutsByItem;
  wishlist: WishlistEntry[];
  builds: Build[];
  communityRoll: (item: DimItem) => InventoryWishListRoll | undefined;
  communityLists: Map<number, WishListRoll[]>;
  perkName: (hash: number) => string;
}) {
  const gear = items.filter(
    (i) => i.instanced && i.power > 0 && (isComparable(i) || i.bucket.inWeapons),
  );
  // Things already marked as junk can't be a reason to delete something else
  const staying = gear.filter((i) => getTag(i) !== 'junk');
  const byId = new Map(gear.map((i) => [i.id, i]));
  const byHash = Map.groupBy(staying, (i) => i.hash);
  const protection = (i: DimItem) => whyProtected(i, getTag(i), Boolean(loadouts[i.id]));
  const pieces = new Map<string, Piece>(
    staying.filter(isComparable).map((i) => [i.id, toPiece(i)]),
  );
  const beaten = new Map(
    findBeaten([...pieces.values()], (id) => Boolean(protection(byId.get(id)!))).map((b) => [
      b.piece.id,
      b.by,
    ]),
  );
  const kindOf = (p: Piece) => `${p.slot}|${p.classType}|${p.setHash ?? ''}|${p.exotic ?? ''}`;
  const kinds = Map.groupBy(pieces.values(), kindOf);

  // The same gun comes back under a new number each time it is reissued, so go by name
  const listsByName = Map.groupBy(communityLists.keys(), perkName);
  // How often the lists ask for each perk on a weapon
  const votesFor = new Map<string, { votes: Map<string, number>; rolls: number }>();
  const listVotes = (gun: string) => {
    let v = votesFor.get(gun);
    if (!v) {
      const rolls = (listsByName.get(gun) ?? [])
        .flatMap((h) => communityLists.get(h) ?? [])
        .filter((r) => !r.isUndesirable);
      const votes = new Map<string, number>();
      for (const r of rolls) {
        for (const name of new Set(
          [...r.recommendedPerks].map((p) => perkName(p).replace(/^Enhanced /, '')),
        )) {
          votes.set(name, (votes.get(name) ?? 0) + 1);
        }
      }
      v = { votes, rolls: rolls.length };
      votesFor.set(gun, v);
    }
    return v;
  };
  const liked = (item: DimItem) => {
    const { votes, rolls } = listVotes(item.name);
    const columns = mainPerks(item);
    return rolls && columns.length === 2 ? likedPerks(columns, votes, rolls) : undefined;
  };

  const facts = (item: DimItem): DropFacts => {
    const isArmor = Boolean(item.bucket.inArmor);
    const wanted = wishlist.filter((w) => w.hash === item.hash && !w.got);
    const match = wanted.find((w) => matchesRoll(item, w, perkName));
    const upgrades = new Set<string>();

    // Builds that spell out the roll they want, unless you already own that roll
    for (const b of builds) {
      for (const [set, rolls] of [
        [b.loadout, b.details],
        [b.wishlist, b.wishlistDetails],
      ] as const) {
        const roll = rolls?.[item.hash];
        if (
          (roll?.perks?.length || Object.keys(roll?.stats ?? {}).length) &&
          set?.equipped.some((e) => e.hash === item.hash) &&
          matchesRoll(item, roll!, perkName) &&
          !byHash.get(item.hash)?.some((o) => o !== item && matchesRoll(o, roll!, perkName))
        ) {
          upgrades.add(b.title);
        }
      }
    }

    const base = {
      isArmor,
      isExotic: item.isExotic,
      wishlist: match && { build: match.from?.title },
      wishlistOtherRoll: wanted.length > 0 && !match,
      protectedBecause: protection(item),
      junk: getTag(item) === 'junk',
    };
    if (isArmor) {
      const piece = pieces.get(item.id) ?? toPiece(item);
      const others = (kinds.get(kindOf(piece)) ?? []).filter((p) => p.id !== item.id);
      for (const o of others) {
        if (beats(piece, o) === 'better') {
          for (const l of loadouts[o.id] ?? []) {
            upgrades.add(l.loadout.name);
          }
        }
      }
      const by = beaten.get(item.id);
      const stronger = piece.exotic ? undefined : strongerPiece(piece, others);
      return {
        ...base,
        upgrades: [...upgrades],
        otherCopies: others.length,
        beatenBy: by && byId.get(by.id)?.name,
        higherPower: by && item.power > by.power,
        strongerPiece: stronger && {
          name: byId.get(stronger.piece.id)?.name ?? 'other piece',
          by: stronger.by,
        },
        nearCopy: byId.get(others.find((o) => isSimilar(o, piece))?.id ?? '')?.name,
        totals: others.length
          ? { mine: total(piece), best: Math.max(...others.map(total)) }
          : undefined,
        bestTotal: others.every((o) => total(o) < total(piece)),
      };
    }
    const others = (byHash.get(item.hash) ?? []).filter((o) => o.id !== item.id);
    const mine = perkColumns(item);
    const roll = communityRoll(item);
    const by = others.find((o) => {
      if (o.tier < item.tier || !sameOrBetterPerks(perkColumns(o), mine)) {
        return false;
      }
      // Two equal copies: the older one stays, so only one of them is called spare
      return (
        !sameOrBetterPerks(mine, perkColumns(o)) ||
        o.tier > item.tier ||
        acquisitionRecencyComparator(item, o) < 0
      );
    });
    const mineLiked = item.isExotic ? undefined : liked(item);
    const best = others
      .filter((o) => o.tier >= item.tier)
      .map((o) => liked(o) ?? [])
      .sort((a, b) => b.length - a.length)[0];
    return {
      ...base,
      upgrades: [...upgrades],
      otherCopies: others.length,
      perks: mineLiked && { liked: mineLiked, best },
      mainPerks: mainPerks(item).map((c) => c.join(' or ')),
      community: roll && (roll.isUndesirable ? 'bad' : 'good'),
      beatenBy: by?.name,
      higherPower: by && item.power > by.power,
    };
  };

  return gear
    .sort(acquisitionRecencyComparator)
    .slice(0, RECENT)
    .map((item) => ({ item, ...judge(facts(item)) }));
}
