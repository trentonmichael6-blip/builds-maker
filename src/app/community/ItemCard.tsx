/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import BungieImage from 'app/dim-ui/BungieImage';
import { DefItemIcon } from 'app/inventory/ItemIcon';
import { useItemDefs } from 'app/sign-in/lite-defs';
import { OwnState } from 'app/wishlist-tab/wishlist';
import { TierType } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import * as styles from './Community.m.scss';
import { Roll } from './types';

/** The perks or stats to look for. */
export function RollText({ roll }: { roll: Roll }) {
  const defs = useItemDefs();
  const stats = Object.entries(roll.stats ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(
      ([h, v]) => `${v} ${defs.Stat.getOptional(parseInt(h, 10))?.displayProperties.name ?? ''}`,
    );
  return (
    <>
      {roll.perks && roll.perks.length > 0 && (
        <span className={styles.perks}>
          {roll.perks.map((h) => {
            const p = defs.InventoryItem.getOptional(h)?.displayProperties;
            return (
              p && (
                <span key={h} title={p.description}>
                  {p.hasIcon && <BungieImage src={p.icon} height={20} width={20} alt="" />}
                  {p.name}
                </span>
              )
            );
          })}
        </span>
      )}
      {stats.length > 0 && <span className={styles.dim}>{stats.join(', ')}</span>}
    </>
  );
}

export default function ItemCard({
  hash,
  roll,
  own,
  children,
  onClick,
}: {
  hash: number;
  roll: Roll;
  /** Left out when nobody is signed in */
  own?: OwnState;
  children?: React.ReactNode;
  onClick: () => void;
}) {
  const defs = useItemDefs();
  const def = defs.InventoryItem.getOptional(hash);
  if (!def) {
    return null;
  }
  return (
    <div className={clsx(styles.item, own && own !== 'have' && styles.needed)}>
      <button type="button" className={styles.itemButton} onClick={onClick}>
        <span className={clsx('item', styles.icon)}>
          <DefItemIcon alt="" itemDef={def} />
        </span>
        <span className={styles.itemText}>
          <b className={clsx(def.inventory?.tierType === TierType.Exotic && styles.exotic)}>
            {def.displayProperties.name}
          </b>
          <span className={styles.dim}>{def.itemTypeDisplayName}</span>
          <RollText roll={roll} />
          <span
            data-print="no"
            className={own === 'have' ? styles.have : own ? styles.need : styles.dim}
          >
            {!own
              ? 'Tap to see where to farm it'
              : own === 'have'
                ? 'You have it'
                : own === 'other-roll'
                  ? 'You own one, different roll'
                  : 'Need it. Tap to see where to farm it'}
          </span>
        </span>
      </button>
      {children}
    </div>
  );
}
