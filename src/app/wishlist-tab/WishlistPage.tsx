/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import ItemCard from 'app/community/ItemCard';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Empty } from 'app/dim-ui/State';
import { t } from 'app/i18next-t';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { allItemsSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { useD2Definitions } from 'app/manifest/selectors';
import { showUndo } from 'app/notifications/undo';
import { usePageTitle } from 'app/utils/hooks';
import { DestinyInventoryItemDefinition } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import * as styles from '../community/Community.m.scss';
import HowToGet from './HowToGet';
import { howToGet, isWeaponOrArmorBucket } from './sources';
import { WishlistEntry, mergeWishlist, ownState, useWishlist } from './wishlist';

/** Everything you're chasing, grouped by what to go do for it. */
export default function WishlistPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Wishlist');
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const allItems = useSelector(allItemsSelector);
  const [wishlist, setWishlist] = useWishlist();
  const [open, setOpen] = useState<WishlistEntry>();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!defs || q.length < 3) {
      return [];
    }
    // The same item is often reissued, so keep the newest of each name and slot
    const newest = new Map<string, DestinyInventoryItemDefinition>();
    for (const d of Object.values(defs.InventoryItem.getAll())) {
      if (
        (d.itemType === 2 || d.itemType === 3) &&
        d.displayProperties?.name.toLowerCase().includes(q) &&
        isWeaponOrArmorBucket(d.inventory?.bucketTypeHash ?? 0)
      ) {
        const key = `${d.displayProperties.name}|${d.itemTypeDisplayName}|${d.classType}`;
        if ((newest.get(key)?.index ?? -1) < d.index) {
          newest.set(key, d);
        }
      }
    }
    return [...newest.values()].sort((a, b) => b.index - a.index).slice(0, 12);
  }, [defs, query]);

  if (!loaded || !defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const perkName = (h: number) => defs.InventoryItem.getOptional(h)?.displayProperties.name ?? '';
  const rows = wishlist
    .filter((e) => defs.InventoryItem.getOptional(e.hash))
    .map((e) => ({
      e,
      own: e.got ? ('have' as const) : ownState(e.hash, e, allItems, perkName),
      how: howToGet(defs, e.hash).title,
    }));
  const needed = rows.filter((r) => r.own !== 'have');
  const done = rows.filter((r) => r.own === 'have');
  const groups = [...Map.groupBy(needed, (r) => r.how)].sort((a, b) => b[1].length - a[1].length);
  const update = (hash: number, change: Partial<WishlistEntry>) =>
    setWishlist(wishlist.map((e) => (e.hash === hash ? { ...e, ...change } : e)));

  const card = ({ e, own }: (typeof rows)[number]) => (
    <ItemCard key={e.hash} hash={e.hash} roll={e} own={own} onClick={() => setOpen(e)}>
      <div className={styles.itemFoot}>
        {e.from && <Link to={`../builds/${e.from.id}`}>For {e.from.title}</Link>}
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => update(e.hash, { got: !e.got })}
        >
          {e.got ? 'Not done' : 'Mark done'}
        </button>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            setWishlist(wishlist.filter((x) => x.hash !== e.hash));
            showUndo('Removed from your wishlist', () => setWishlist(wishlist));
          }}
        >
          Remove
        </button>
      </div>
    </ItemCard>
  );

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Wishlist</h1>
      <p>
        {needed.length
          ? `${needed.length} to farm, ${done.length} done. Tap an item to see where to get it.`
          : 'Nothing left to farm. Add items here, or from any build.'}
      </p>
      <div className={styles.filters}>
        <input
          type="search"
          aria-label="Add an item"
          placeholder="Add any weapon or armor by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {results.length > 0 && (
        <div className={styles.results}>
          {results.map((d) => (
            <button
              type="button"
              key={d.hash}
              onClick={() => {
                setWishlist(mergeWishlist(wishlist, [{ hash: d.hash, added: Date.now() }]));
                setQuery('');
              }}
            >
              <span className="item">
                <DefItemIcon alt="" itemDef={d} />
              </span>
              <span>
                <b>{d.displayProperties.name}</b>
                <span className={styles.dim}>{d.itemTypeDisplayName}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {query.trim().length > 2 && !results.length && <Empty>Nothing by that name.</Empty>}
      {groups.map(([how, list]) => (
        <section key={how}>
          <h2>{how}</h2>
          <div className={styles.items}>{list.map(card)}</div>
        </section>
      ))}
      {done.length > 0 && (
        <section>
          <h2>Done</h2>
          <div className={styles.items}>{done.map(card)}</div>
        </section>
      )}
      {open && (
        <HowToGet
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
