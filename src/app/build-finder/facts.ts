/** Turns the player's real items into the plain facts the build rules use. */
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { DimItem, PluggableInventoryItemDefinition } from 'app/inventory/item-types';
import { inGameArmorEnergyRules } from 'app/loadout-builder/types';
import { calculateAssumedMasterworkStats } from 'app/loadout-drawer/loadout-utils';
import { filterMap } from 'app/utils/collections';
import { compareBy } from 'app/utils/comparators';
import { isKillTrackerSocket, itemCanBeInLoadout } from 'app/utils/item-utils';
import {
  aspectSocketCategoryHashes,
  fragmentSocketCategoryHashes,
  getExtraIntrinsicPerkSockets,
  getIntrinsicArmorPerkSocket,
  getSocketsByIndexes,
  getWeaponArchetypeSocket,
  getWeaponSockets,
} from 'app/utils/socket-utils';
import { DamageType, DestinyAmmunitionType, DestinyClass } from 'bungie-api-ts/destiny2';
import { BucketHashes, StatHashes } from 'data/d2/generated-enums';
import {
  Armor,
  ArmorSlot,
  Plug,
  PlugKind,
  Pool,
  StatName,
  Stats,
  Subclass,
  Weapon,
  WeaponSlot,
  noStats,
  weaponTypes,
} from './engine';

export const statHashes: Record<StatName, StatHashes> = {
  weapons: StatHashes.Weapons,
  health: StatHashes.Health,
  class: StatHashes.Class,
  grenade: StatHashes.Grenade,
  super: StatHashes.Super,
  melee: StatHashes.Melee,
};
const statEntries = Object.entries(statHashes) as [StatName, number][];

export const weaponSlotFor: Record<number, WeaponSlot> = {
  [BucketHashes.KineticWeapons]: 'kinetic',
  [BucketHashes.EnergyWeapons]: 'energy',
  [BucketHashes.PowerWeapons]: 'power',
};
export const armorSlotFor: Record<number, ArmorSlot> = {
  [BucketHashes.Helmet]: 'helmet',
  [BucketHashes.Gauntlets]: 'arms',
  [BucketHashes.ChestArmor]: 'chest',
  [BucketHashes.LegArmor]: 'legs',
  [BucketHashes.ClassArmor]: 'classItem',
};
export const elementNames: Partial<Record<DamageType, string>> = {
  [DamageType.Kinetic]: 'kinetic',
  [DamageType.Arc]: 'arc',
  [DamageType.Thermal]: 'solar',
  [DamageType.Void]: 'void',
  [DamageType.Stasis]: 'stasis',
  [DamageType.Strand]: 'strand',
};

/** What a perk, aspect or ability says it does. */
export function plugText(defs: D2ManifestDefinitions, def: PluggableInventoryItemDefinition) {
  const own = def.displayProperties.description;
  const perks = filterMap(
    def.perks ?? [],
    (p) => defs.SandboxPerk.getOptional(p.perkHash)?.displayProperties.description,
  );
  return [...new Set([own, ...perks])].filter(Boolean).join(' ');
}

function weaponFacts(defs: D2ManifestDefinitions, item: DimItem, maxPower: number): Weapon {
  const category = getWeaponSockets(item, {})?.perks;
  const perks = filterMap(
    category && item.sockets ? getSocketsByIndexes(item.sockets, category.socketIndexes) : [],
    (s) => (isKillTrackerSocket(s) ? undefined : s.plugged?.plugDef),
  );
  const intrinsic = item.isExotic ? getWeaponArchetypeSocket(item)?.plugged?.plugDef : undefined;
  const type = item.typeName.toLowerCase();
  return {
    id: item.id,
    hash: item.hash,
    name: item.name,
    text: [intrinsic, ...perks].map((p) => (p ? plugText(defs, p) : '')).join(' '),
    slot: weaponSlotFor[item.bucket.hash],
    exotic: item.isExotic,
    element: elementNames[item.element?.enumValue ?? DamageType.None] ?? '',
    ammo:
      item.ammoType === DestinyAmmunitionType.Primary
        ? 'primary'
        : item.ammoType === DestinyAmmunitionType.Special
          ? 'special'
          : 'heavy',
    type: weaponTypes.find((t) => type.includes(t)) ?? type,
    perks: perks.map((p) => p.displayProperties.name),
    power: maxPower ? item.power / maxPower : 0,
    tier: item.tier ?? 0,
  };
}

function armorFacts(defs: D2ManifestDefinitions, item: DimItem): Armor {
  const byHash = calculateAssumedMasterworkStats(item, inGameArmorEnergyRules);
  const stats = noStats();
  for (const [name, hash] of statEntries) {
    stats[name] = byHash[hash] ?? 0;
  }
  const text = item.isExotic
    ? filterMap(
        [getIntrinsicArmorPerkSocket(item), ...getExtraIntrinsicPerkSockets(item)],
        (s) => s?.plugged && plugText(defs, s.plugged.plugDef),
      ).join(' ')
    : '';
  return {
    id: item.id,
    hash: item.hash,
    name: item.name,
    text,
    slot: armorSlotFor[item.bucket.hash],
    exotic: item.isExotic,
    stats,
    set: item.setBonus && {
      hash: item.setBonus.hash,
      name: item.setBonus.displayProperties.name,
      bonuses: filterMap(item.setBonus.setPerks, (p) => {
        const d = defs.SandboxPerk.getOptional(p.sandboxPerkHash)?.displayProperties;
        return d && { name: d.name, text: d.description, count: p.requiredSetCount };
      }),
    },
  };
}

export function plugKind(categoryHash: number, identifier: string): PlugKind | undefined {
  if (aspectSocketCategoryHashes.includes(categoryHash)) {
    return 'aspect';
  }
  if (fragmentSocketCategoryHashes.includes(categoryHash)) {
    return 'fragment';
  }
  const end = identifier.split('.').at(-1) ?? '';
  return (
    {
      supers: 'super',
      melee: 'melee',
      grenades: 'grenade',
      class_abilities: 'classAbility',
      movement: 'jump',
    } as const
  )[end];
}

function subclassFacts(
  defs: D2ManifestDefinitions,
  item: DimItem,
  unlocked: Set<number>,
): Subclass {
  const sockets: Subclass['sockets'] = [];
  let prismatic = false;
  for (const category of item.sockets?.categories ?? []) {
    for (const socket of getSocketsByIndexes(item.sockets!, category.socketIndexes)) {
      const all = (socket.plugSet?.plugs ?? []).filter(
        (p) => p.plugDef.hash !== socket.emptyPlugItemHash,
      );
      const identifier = all[0]?.plugDef.plug.plugCategoryIdentifier ?? '';
      const kind = plugKind(category.category.hash, identifier);
      if (!kind) {
        continue;
      }
      prismatic ||= identifier.includes('.prism.');
      const role = kind === 'aspect' || kind === 'fragment' || kind === 'jump' ? undefined : kind;
      // What you have on now goes first, so it wins ties
      const options = all
        .filter((p) => unlocked.has(p.plugDef.hash))
        .sort(compareBy((p) => p.plugDef.hash !== socket.plugged?.plugDef.hash))
        .map(({ plugDef }): Plug => {
          const stats: Partial<Stats> = {};
          for (const s of plugDef.investmentStats) {
            const name = statEntries.find(([, h]) => h === s.statTypeHash)?.[0];
            if (name) {
              stats[name] = s.value;
            }
          }
          return {
            hash: plugDef.hash,
            name: plugDef.displayProperties.name,
            text: plugText(defs, plugDef),
            role,
            stats,
            capacity:
              kind === 'aspect'
                ? plugDef.investmentStats.find(
                    (s) => s.statTypeHash === StatHashes.AspectEnergyCapacity,
                  )?.value
                : undefined,
          };
        });
      sockets.push({ index: socket.socketIndex, kind, options });
    }
  }
  return {
    id: item.id,
    hash: item.hash,
    name: item.name,
    element: prismatic ? 'prismatic' : (elementNames[item.element?.enumValue ?? 0] ?? ''),
    sockets,
  };
}

/** Everything this character could put in a build. */
export function readPool(
  defs: D2ManifestDefinitions,
  allItems: DimItem[],
  storeId: string,
  classType: DestinyClass,
  unlocked: Set<number>,
): Pool {
  const usable = allItems.filter(
    (i) =>
      itemCanBeInLoadout(i) &&
      !i.location.inPostmaster &&
      (i.isExotic || i.rarity === 'Legendary' || i.bucket.hash === BucketHashes.Subclass),
  );
  const weapons = usable.filter((i) => i.bucket.hash in weaponSlotFor);
  const maxPower = Math.max(0, ...weapons.map((i) => i.power));
  return {
    weapons: weapons.map((i) => weaponFacts(defs, i, maxPower)),
    armor: usable
      .filter((i) => i.bucket.hash in armorSlotFor && i.classType === classType && i.energy)
      .map((i) => armorFacts(defs, i)),
    subclasses: usable
      .filter(
        (i) =>
          i.bucket.hash === BucketHashes.Subclass &&
          i.owner === storeId &&
          i.classType === classType,
      )
      .map((i) => subclassFacts(defs, i, unlocked))
      .filter((s) => s.sockets.some((x) => x.kind === 'super' && x.options.length)),
  };
}
