import { LookupTable } from 'app/utils/util-types';
import { DestinyAmmunitionType } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import heavy from 'destiny-icons/general/ammo-heavy.svg';
import primary from 'destiny-icons/general/ammo-primary.svg';
import special from 'destiny-icons/general/ammo-special.svg';
import * as styles from './AmmoIcon.m.scss';

const ammoIcons: LookupTable<DestinyAmmunitionType, string> = {
  [DestinyAmmunitionType.Primary]: primary,
  [DestinyAmmunitionType.Special]: special,
  [DestinyAmmunitionType.Heavy]: heavy,
};

const ammoNames: Record<DestinyAmmunitionType, string> = {
  [DestinyAmmunitionType.None]: '',
  [DestinyAmmunitionType.Unknown]: '',
  [DestinyAmmunitionType.Primary]: 'Primary ammo',
  [DestinyAmmunitionType.Special]: 'Special ammo',
  [DestinyAmmunitionType.Heavy]: 'Heavy ammo',
};

export function AmmoIcon({ type, className }: { type: DestinyAmmunitionType; className?: string }) {
  return (
    <img alt={ammoNames[type]} className={clsx(styles.ammoIcon, className)} src={ammoIcons[type]} />
  );
}
