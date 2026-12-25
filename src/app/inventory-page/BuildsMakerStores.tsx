import StoreHeading from 'app/character-tile/StoreHeading';
import { itemPop } from 'app/dim-ui/scroll';
import { t } from 'app/i18next-t';
import { InventoryBucket, InventoryBuckets } from 'app/inventory/inventory-buckets';
import { locateItem$ } from 'app/inventory/locate-item';
import { DimStore } from 'app/inventory/store-types';
import { findItemsByBucket, getCurrentStore, getVault } from 'app/inventory/stores-helpers';
import ItemFeedSidebar from 'app/item-feed/ItemFeedSidebar';
import { useSetting } from 'app/settings/hooks';
import StoreStats from 'app/store-stats/StoreStats';
import { useEventBusListener } from 'app/utils/hooks';
import clsx from 'clsx';
import { BucketHashes } from 'data/d2/generated-enums';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import { searchFilterSelector } from '../search/items/item-search-filter';
import { querySelector } from '../shell/selectors';
import * as styles from './BuildsMakerStores.m.scss';
import { CollapsibleContainer } from './DesktopStores';
import StoreBucket from './StoreBucket';
import StoreInventoryItem from './StoreInventoryItem';
import './Stores.scss';

/**
 * The Builds Maker inventory: what you have equipped, laid out like the in-game
 * character screen. Each slot opens to show what's on you and what's in the vault.
 */
export default function BuildsMakerStores({
  stores,
  buckets,
  onClassic,
}: {
  stores: DimStore[];
  buckets: InventoryBuckets;
  onClassic: () => void;
}) {
  const [storeId, setStoreId] = useState<string>();
  useEventBusListener(locateItem$, itemPop);
  const vault = getVault(stores);
  const store = stores.find((s) => s.id === storeId && !s.isVault) ?? getCurrentStore(stores);
  if (!vault || !store) {
    return null;
  }
  const characters = stores.filter((s) => !s.isVault);
  const slots = (category: string) => buckets.byCategory[category] ?? [];
  const others = Object.entries(buckets.byCategory).filter(
    ([category]) => category !== 'Weapons' && category !== 'Armor',
  );

  return (
    <div className={styles.page} role="main" aria-label={t('Header.Inventory')}>
      {characters.length > 1 && (
        <div className={styles.characters}>
          {characters.map((s) => (
            <button
              type="button"
              key={s.id}
              className={clsx('dim-button', { selected: s.id === store.id })}
              onClick={() => setStoreId(s.id)}
            >
              {s.className} {s.powerLevel}
            </button>
          ))}
        </div>
      )}
      <div className={styles.top}>
        <div className={styles.plate}>
          <StoreHeading store={store} />
          <StoreStats store={store} />
        </div>
        <div className={styles.plate}>
          <StoreHeading store={vault} />
          <StoreStats store={vault} />
        </div>
      </div>
      <div className={styles.columns}>
        {(['Weapons', 'Armor'] as const).map((category) => (
          <section key={category}>
            <h2>{t(`Bucket.${category}`)}</h2>
            {slots(category)
              .filter((b) => b.hash !== BucketHashes.Subclass)
              .map((bucket) => (
                <Slot key={bucket.hash} bucket={bucket} store={store} vault={vault} />
              ))}
          </section>
        ))}
      </div>
      <div className={styles.rest}>
        {others.map(([category, inventoryBucket]) => (
          <CollapsibleContainer
            key={category}
            category={category}
            inventoryBucket={inventoryBucket}
            buckets={buckets}
            stores={[store, vault]}
            currentStore={store}
            vault={vault}
            singleCharacter={false}
            vaultUnder={false}
          />
        ))}
      </div>
      <button type="button" className="dim-button" onClick={onClassic}>
        Switch to the classic DIM layout
      </button>
      {$featureFlags.itemFeed && <ItemFeedSidebar />}
    </div>
  );
}

function Slot({
  bucket,
  store,
  vault,
}: {
  bucket: InventoryBucket;
  store: DimStore;
  vault: DimStore;
}) {
  const [open, setOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [alwaysShowVault] = useSetting('vaultBelow');
  const filter = useSelector(searchFilterSelector);
  const searching = Boolean(useSelector(querySelector));

  const onYou = findItemsByBucket(store, bucket.hash);
  const equipped = onYou.find((i) => i.equipped);
  const held = onYou.filter((i) => !i.equipped);
  const inVault = findItemsByBucket(vault, bucket.hash);
  // Open any slot that has a match so search results are never hidden
  const showHeld = open || (searching && onYou.some((i) => !i.equipped && filter(i)));
  const showVault = vaultOpen || alwaysShowVault || (searching && inVault.some(filter));

  return (
    <div className={styles.slot}>
      <div className={styles.row}>
        {equipped && (
          <div className={styles.equipped}>
            <StoreInventoryItem item={equipped} />
          </div>
        )}
        <button
          type="button"
          className={styles.name}
          aria-expanded={showHeld}
          title="Open this slot to drag items into it"
          onClick={() => setOpen(!open)}
        >
          <b className={clsx({ [styles.exotic]: equipped?.isExotic })}>
            {equipped?.name ?? bucket.name}
          </b>
          <span>{bucket.name}</span>
        </button>
        <button
          type="button"
          className={clsx('dim-button', { selected: showVault })}
          aria-expanded={showVault}
          onClick={() => setVaultOpen(!vaultOpen)}
        >
          Vault {inVault.length}
        </button>
        {!showHeld && held.length > 0 && (
          <div className={styles.strip}>
            {held.map((i) => (
              <StoreInventoryItem key={i.index} item={i} />
            ))}
          </div>
        )}
      </div>
      {showHeld && (
        <div className={clsx(styles.held, 'store-cell')}>
          <StoreBucket store={store} bucket={bucket} singleCharacter={false} />
        </div>
      )}
      {showVault && (
        <div className={clsx(styles.vault, 'store-cell', 'vault')}>
          <StoreBucket store={vault} bucket={bucket} singleCharacter={false} />
        </div>
      )}
    </div>
  );
}
