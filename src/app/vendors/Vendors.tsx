import CheckButton from 'app/dim-ui/CheckButton';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Empty } from 'app/dim-ui/State';
import { t } from 'app/i18next-t';
import { useLoadStores } from 'app/inventory/store/hooks';
import { getCurrentStore } from 'app/inventory/stores-helpers';
import { useD2Definitions } from 'app/manifest/selectors';
import { useSetting } from 'app/settings/hooks';
import ErrorPanel from 'app/shell/ErrorPanel';
import { AppIcon, faCheck } from 'app/shell/icons';
import { querySelector } from 'app/shell/selectors';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { compareBy, reverseComparator } from 'app/utils/comparators';
import { usePageTitle } from 'app/utils/hooks';
import { matchesRoll, ownState, useWishlist } from 'app/wishlist-tab/wishlist';
import { wishListFunctionSelector } from 'app/wishlists/selectors';
import clsx from 'clsx';
import { PanInfo, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { DestinyAccount } from '../accounts/destiny-account';
import CharacterSelect from '../dim-ui/CharacterSelect';
import ErrorBoundary from '../dim-ui/ErrorBoundary';
import { DimItem } from '../inventory/item-types';
import { allItemsSelector, sortedStoresSelector } from '../inventory/selectors';
import Vendor from './Vendor';
import * as styles from './Vendors.m.scss';
import { setShowUnacquiredOnly } from './actions';
import { D2Vendor, filterVendorGroups } from './d2-vendors';
import { forYou, isUseful, reasons, worth } from './for-you';
import { useLoadVendors } from './hooks';
import {
  ownedVendorItemsSelector,
  showUnacquiredVendorItemsOnlySelector,
  subVendorsForCharacterSelector,
  vendorGroupsForCharacterSelector,
  vendorItemFilterSelector,
  vendorsByCharacterSelector,
} from './selectors';
import { hideVendorSheet } from './single-vendor/single-vendor-sheet';

/**
 * The "All Vendors" page for D2 that shows all the rotating vendors.
 */
export default function Vendors({ account }: { account: DestinyAccount }) {
  const defs = useD2Definitions();
  const dispatch = useThunkDispatch();
  const stores = useSelector(sortedStoresSelector);
  const vendors = useSelector(vendorsByCharacterSelector);
  usePageTitle(t('Vendors.Vendors'));

  const shouldFilterToUnacquired = useSelector(showUnacquiredVendorItemsOnlySelector);
  const [hideSilverItems, setHideSilverItems] = useSetting('vendorsHideSilverItems');

  // once the page is loaded, user can select this
  const [userSelectedStoreId, setUserSelectedStoreId] = useState<string>();
  // each render without a user selection, retry getting a character ID to use
  const storeId = userSelectedStoreId || getCurrentStore(stores)?.id;

  let vendorGroups = useSelector(vendorGroupsForCharacterSelector(storeId));
  const ownedItemHashes = useSelector(ownedVendorItemsSelector(storeId));

  const [wishlist] = useWishlist();
  const allItems = useSelector(allItemsSelector);
  const wishListRoll = useSelector(wishListFunctionSelector);
  const searching = Boolean(useSelector(querySelector));
  const subVendors = useSelector(subVendorsForCharacterSelector(storeId));
  const vendorFilter = useSelector(vendorItemFilterSelector(storeId));

  useLoadStores(account);
  useLoadVendors(account, storeId);

  // Hide the vendor sheets when switching characters
  useEffect(() => {
    hideVendorSheet();
  }, [storeId]);

  // Turn off "show unacquired only" when leaving Vendors page
  // to prevent it from applying to artifact on the Inventory page
  useEffect(
    () => () => {
      dispatch(setShowUnacquiredOnly(false));
    },
    [dispatch],
  );

  const handleSwipe = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    // Velocity is in px/ms
    if (Math.abs(info.offset.x) < 10 || Math.abs(info.velocity.x) < 300) {
      return;
    }

    const direction = -Math.sign(info.velocity.x);

    const characters = stores.filter((s) => !s.isVault);

    const selectedStoreIndex = storeId
      ? characters.findIndex((s) => s.id === storeId)
      : characters.findIndex((s) => s.current);

    if (direction > 0 && selectedStoreIndex < characters.length - 1) {
      setUserSelectedStoreId(characters[selectedStoreIndex + 1].id);
    } else if (direction < 0 && selectedStoreIndex > 0) {
      setUserSelectedStoreId(characters[selectedStoreIndex - 1].id);
    }
  };

  const vendorData = storeId ? vendors[storeId] : undefined;
  const vendorsResponse = vendorData?.vendorsResponse;

  if (!vendorsResponse && vendorData?.error) {
    return (
      <div className="dim-page">
        <ErrorPanel error={vendorData.error} />
      </div>
    );
  }

  if (!stores.length) {
    return (
      <div className="dim-page">
        <ShowPageLoading message={t('Loading.Profile')} />
      </div>
    );
  }

  const selectedStore = stores.find((s) => s.id === storeId)!;
  const currencyLookups = vendorsResponse?.currencyLookups.data?.itemQuantities;

  vendorGroups = filterVendorGroups(vendorGroups, vendorFilter);
  const perkName = (h: number) => defs?.InventoryItem.getOptional(h)?.displayProperties.name ?? '';
  const isWanted = (item: DimItem) => {
    const entry = wishlist.find((e) => !e.got && e.hash === item.hash);
    return Boolean(
      entry &&
      ownState(entry.hash, entry, allItems, perkName) !== 'have' &&
      matchesRoll(item, entry, perkName),
    );
  };
  const isGoodRoll = (item: DimItem) => {
    const roll = wishListRoll(item);
    return Boolean(roll && !roll.isUndesirable);
  };

  const all = vendorGroups.flatMap((g) => g.vendors);
  const why = new Map(all.map((v) => [v.def.hash, forYou(v, isWanted, isGoodRoll, subVendors)]));
  const useful = all
    .filter((v) => isUseful(why.get(v.def.hash)!))
    .toSorted(reverseComparator(compareBy((v) => worth(why.get(v.def.hash)!))));
  const others = vendorGroups
    .map((g) => ({ ...g, vendors: g.vendors.filter((v) => !useful.includes(v)) }))
    .filter((g) => g.vendors.length);
  const show = (vendor: D2Vendor, reason?: string) => (
    <ErrorBoundary key={vendor.def.hash} name="Vendor">
      <Vendor
        vendor={vendor}
        reason={reason}
        // A search has to show what it found
        open={Boolean(reason)}
        forceOpen={searching}
        ownedItemHashes={ownedItemHashes}
        currencyLookups={currencyLookups!}
        characterId={selectedStore.id}
      />
    </ErrorBoundary>
  );

  return (
    <div className={clsx('dim-page', styles.page)}>
      <header className={styles.head}>
        <h1>{t('Vendors.Vendors')}</h1>
        {selectedStore && (
          <CharacterSelect
            stores={stores}
            selectedStore={selectedStore}
            onCharacterChanged={setUserSelectedStoreId}
          />
        )}
      </header>
      <div className={styles.buttons}>
        <CheckButton
          name="filter-to-unacquired"
          checked={shouldFilterToUnacquired}
          onChange={(val) => dispatch(setShowUnacquiredOnly(val))}
        >
          {t('Vendors.FilterToUnacquired')}
        </CheckButton>
        <CheckButton
          name="vendorsHideSilverItems"
          checked={hideSilverItems}
          onChange={setHideSilverItems}
        >
          {t('Vendors.HideSilverItems')}
        </CheckButton>
      </div>
      <motion.div className="horizontal-swipable" onPanEnd={handleSwipe}>
        {currencyLookups && defs ? (
          <>
            <p className={styles.key}>
              <span>
                <AppIcon className={styles.own} icon={faCheck} /> You own this
              </span>
              <span>
                <AppIcon className={styles.had} icon={faCheck} /> You had it before
              </span>
            </p>
            <section>
              <h2>For you</h2>
              {useful.length > 0 ? (
                useful.map((v) => show(v, reasons(why.get(v.def.hash)!)))
              ) : (
                <Empty>
                  {all.length
                    ? 'Nobody sells a gun or armor you still need right now.'
                    : 'Nothing matches. Clear the search or a filter.'}
                </Empty>
              )}
            </section>
            {others.map((group) => (
              <section key={group.def.hash}>
                <h2>{group.def.categoryName}</h2>
                {group.vendors.map((v) => show(v))}
              </section>
            ))}
          </>
        ) : (
          <ShowPageLoading message={t('Loading.Vendors')} />
        )}
      </motion.div>
    </div>
  );
}
