/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { Roll } from 'app/community/types';
import Sheet from 'app/dim-ui/Sheet';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { allItemsSelector, currentStoreSelector } from 'app/inventory/selectors';
import { useD2Definitions } from 'app/manifest/selectors';
import { accountRoute } from 'app/routes';
import { loadHowTo, useItemDefs } from 'app/sign-in/lite-defs';
import { RootState } from 'app/store/types';
import { vendorName, weekend } from 'app/today/today';
import { useLoadVendors } from 'app/vendors/hooks';
import { characterVendorItemsSelector } from 'app/vendors/selectors';
import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import * as styles from '../community/Community.m.scss';
import { RollText } from '../community/ItemCard';
import { HowTo, howToGet } from './sources';
import { mergeWishlist, ownState, useWishlist } from './wishlist';

const unknown: HowTo = {
  title: "Couldn't look this up",
  steps: ['Check your connection and try again.'],
  vendors: [],
};

/** Signed out, the answer is already worked out in a small file. */
export function useHowTo(hash: number) {
  const full = useD2Definitions();
  const [lite, setLite] = useState<HowTo>();
  useEffect(() => {
    if (!full) {
      loadHowTo(hash)
        .then((how) => setLite(how ?? unknown))
        .catch(() => setLite(unknown));
    }
  }, [full, hash]);
  return useMemo(() => (full ? howToGet(full, hash) : lite), [full, hash, lite]);
}

/** Tap an item, see where to go farm it. */
export default function HowToGet({
  account,
  hash,
  roll,
  from,
  onClose,
}: {
  /** Left out when nobody is signed in */
  account?: DestinyAccount;
  hash: number;
  roll: Roll;
  from?: { id: string; title: string };
  onClose: () => void;
}) {
  const defs = useItemDefs();
  const full = useD2Definitions();
  const store = useSelector(currentStoreSelector);
  const allItems = useSelector(allItemsSelector);
  useLoadVendors(account, store?.id);
  const vendorItems = useSelector((s: RootState) => characterVendorItemsSelector(s, store?.id));
  const [wishlist, setWishlist] = useWishlist();
  const def = defs.InventoryItem.get(hash);
  const how = useHowTo(hash);
  const perkName = (h: number) => defs.InventoryItem.getOptional(h)?.displayProperties.name ?? '';
  const own = ownState(hash, roll, allItems, perkName);
  const today = [
    ...new Set(
      vendorItems
        .filter((i) => i.hash === hash && i.vendor)
        .map((i) => vendorName(full?.Vendor.get(i.vendor!.vendorHash)?.displayProperties.name))
        // Bungie keeps sending Xûr's old stock after he leaves
        .filter((name) => name && (name !== 'Xûr' || weekend(Date.now()).open)),
    ),
  ];
  const listed = wishlist.some((e) => e.hash === hash);

  return (
    <Sheet
      onClose={onClose}
      header={
        <div className={styles.howHeader}>
          <div className="item">
            <DefItemIcon alt="" itemDef={def} />
          </div>
          <div>
            <h1>{def.displayProperties.name}</h1>
            <span>{def.itemTypeDisplayName}</span>
          </div>
        </div>
      }
    >
      <div className={styles.how}>
        {account && (
          <p className={own === 'have' ? styles.today : styles.own}>
            {own === 'have'
              ? 'You already have this roll.'
              : own === 'other-roll'
                ? 'You own one, but not with this roll.'
                : "You don't own this yet."}
          </p>
        )}
        <RollText roll={roll} />
        <h2>{how?.title ?? 'Looking it up…'}</h2>
        {how && how.steps.length > 0 && (
          <ol>
            {how.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        )}
        {today.length > 0 && (
          <p className={styles.today}>
            <b>On sale now:</b> {today.join(', ')}. Check the roll before you buy.
          </p>
        )}
        {how && how.vendors.length > 0 && (
          <p>
            <b>Vendors that can carry it:</b> {how.vendors.join(', ')}
          </p>
        )}
        {how?.gameText && <p className={styles.dim}>In game it says: {how.gameText}</p>}
        {def.itemType === 3 && (
          <p>
            <Link to={account ? `${accountRoute(account)}/guns/${hash}` : `/guns/${hash}`}>
              See the {def.displayProperties.name} page
            </Link>
          </p>
        )}
        {account && (
          <div className={styles.row}>
            <button
              type="button"
              className="dim-button"
              onClick={() =>
                setWishlist(
                  listed
                    ? wishlist.filter((e) => e.hash !== hash)
                    : mergeWishlist(wishlist, [{ hash, ...roll, from, added: Date.now() }]),
                )
              }
            >
              {listed ? 'Remove from wishlist' : 'Add to wishlist'}
            </button>
            <Link className="dim-button" to={`${accountRoute(account)}/armory/${hash}`}>
              Full item page
            </Link>
            <Link className="dim-button" to={`${accountRoute(account)}/vendors`}>
              Vendors
            </Link>
          </div>
        )}
      </div>
    </Sheet>
  );
}
