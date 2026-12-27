import StoreHeading from 'app/character-tile/StoreHeading';
import { itemPop } from 'app/dim-ui/scroll';
import { t } from 'app/i18next-t';
import { InventoryBucket, InventoryBuckets } from 'app/inventory/inventory-buckets';
import { locateItem$ } from 'app/inventory/locate-item';
import { DimStore } from 'app/inventory/store-types';
import { findItemsByBucket, getCurrentStore, getVault } from 'app/inventory/stores-helpers';
import ItemFeedSidebar from 'app/item-feed/ItemFeedSidebar';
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
import GearSize, { useGearSize } from './GearSize';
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
  const [size] = useGearSize();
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
    <div
      className={clsx(styles.page, size === 'comfortable' && styles.comfortable)}
      role="main"
      aria-label={t('Header.Inventory')}
    >
      <div className={styles.tools}>
        <div className={styles.characters}>
          {(characters.length > 1 ? characters : []).map((s) => (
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
        <GearSize />
      </div>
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
        Show all my characters side by side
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
  // The search during which they closed this slot, so it stays closed until they search for something else
  const [closedFor, setClosedFor] = useState<string>();
  const filter = useSelector(searchFilterSelector);
  const query = useSelector(querySelector);
  const searching = Boolean(query) && query !== closedFor;

  const onYou = findItemsByBucket(store, bucket.hash);
  const equipped = onYou.find((i) => i.equipped);
  const held = onYou.filter((i) => !i.equipped);
  const inVault = findItemsByBucket(vault, bucket.hash);
  // Open any slot that has a match so search results are never hidden
  const showHeld = open || (searching && onYou.some((i) => !i.equipped && filter(i)));
  const showVault = vaultOpen || (searching && inVault.some(filter));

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
          onClick={() => {
            setOpen(!showHeld);
            setClosedFor(showHeld ? query : undefined);
          }}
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
          title="Open this slot and its vault, to drag gear between them"
          // Both at once, so there is somewhere to drag to
          onClick={() => {
            setVaultOpen(!showVault);
            setOpen(!showVault);
            setClosedFor(showVault ? query : undefined);
          }}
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
