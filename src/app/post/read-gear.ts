/**
 * Reads a shared loadout the way the Build Finder reads your own items, so a post can
 * be filled in from the same rules. It only needs item numbers, not the items themselves.
 */
import {
  Armor,
  Picks,
  Plug,
  Subclass,
  Thing,
  Weapon,
  noStats,
  weaponTypes,
} from 'app/build-finder/engine';
import {
  armorSlotFor,
  elementNames,
  plugKind,
  plugText,
  weaponSlotFor,
} from 'app/build-finder/facts';
import { Rolls, SharedLoadout } from 'app/community/types';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { PluggableInventoryItemDefinition } from 'app/inventory/item-types';
import { filterMap } from 'app/utils/collections';
import {
  DestinyAmmunitionType,
  DestinyInventoryItemDefinition,
  TierType,
} from 'bungie-api-ts/destiny2';
import { BucketHashes } from 'data/d2/generated-enums';

const rollPlug =
  /^(?:barrels|tubes|magazines|magazines_gl|batteries|scopes|hafts|bowstring|arrows|blades|guards|stocks|grips|frames|origins)$/;

const plugDef = (defs: D2ManifestDefinitions, hash: number | undefined) => {
  const d = hash ? defs.InventoryItem.getOptional(hash) : undefined;
  return d?.plug ? (d as PluggableInventoryItemDefinition) : undefined;
};

/** The perks someone picked in a shared loadout, when it says. */
export function rollsFrom(defs: D2ManifestDefinitions, shared: SharedLoadout): Rolls {
  const rolls: Rolls = {};
  for (const i of shared.equipped) {
    const bucket = defs.InventoryItem.getOptional(i.hash)?.inventory?.bucketTypeHash ?? 0;
    if (bucket in weaponSlotFor) {
      const perks = Object.values(i.socketOverrides ?? {}).filter((h) =>
        rollPlug.test(plugDef(defs, h)?.plug.plugCategoryIdentifier ?? ''),
      );
      if (perks.length) {
        rolls[i.hash] = { perks: perks.slice(0, 6) };
      }
    }
  }
  return rolls;
}

/** What an exotic does, in Bungie's words. */
const intrinsicText = (defs: D2ManifestDefinitions, def: DestinyInventoryItemDefinition) =>
  filterMap(def.sockets?.socketEntries ?? [], (s) => {
    const p = plugDef(defs, s.singleInitialItemHash);
    return p?.plug.plugCategoryIdentifier.includes('intrinsic') ? plugText(defs, p) : undefined;
  }).join(' ');

function readSubclass(
  defs: D2ManifestDefinitions,
  def: DestinyInventoryItemDefinition,
  overrides: { [socketIndex: number]: number },
): Picks['subclass'] {
  const plugs: { [socketIndex: number]: Plug } = {};
  const sockets: Subclass['sockets'] = [];
  let prismatic = false;
  for (const [i, hash] of Object.entries(overrides)) {
    const index = Number(i);
    const d = plugDef(defs, hash);
    const category = def.sockets?.socketCategories.find((c) => c.socketIndexes.includes(index));
    const kind = d && plugKind(category?.socketCategoryHash ?? 0, d.plug.plugCategoryIdentifier);
    if (!d || !kind || d.displayProperties.name.startsWith('Empty ')) {
      continue;
    }
    prismatic ||= d.plug.plugCategoryIdentifier.includes('.prism.');
    plugs[index] = {
      hash,
      name: d.displayProperties.name,
      text: plugText(defs, d),
      role: kind === 'aspect' || kind === 'fragment' || kind === 'jump' ? undefined : kind,
    };
    sockets.push({ index, kind, options: [plugs[index]] });
  }
  return {
    subclass: {
      id: String(def.hash),
      hash: def.hash,
      name: def.displayProperties.name,
      element: prismatic ? 'prismatic' : (elementNames[def.talentGrid?.hudDamageType ?? 0] ?? ''),
      sockets,
    },
    plugs,
  };
}

export function readGear(defs: D2ManifestDefinitions, shared: SharedLoadout, rolls: Rolls): Picks {
  const picks: Picks = { weapons: {}, armor: {} };
  for (const i of shared.equipped) {
    const def = defs.InventoryItem.getOptional(i.hash);
    const bucket = def?.inventory?.bucketTypeHash ?? 0;
    if (!def) {
      continue;
    }
    const exotic = def.inventory?.tierType === TierType.Exotic;
    const base = {
      id: String(i.hash),
      hash: i.hash,
      name: def.displayProperties.name,
      exotic,
    };
    if (bucket in weaponSlotFor) {
      const slot = weaponSlotFor[bucket];
      const perks = filterMap(rolls[i.hash]?.perks ?? [], (h) => plugDef(defs, h));
      const type = (def.itemTypeDisplayName ?? '').toLowerCase();
      const ammo = def.equippingBlock?.ammoType;
      picks.weapons[slot] = {
        ...base,
        slot,
        text: [exotic ? intrinsicText(defs, def) : '', ...perks.map((p) => plugText(defs, p))]
          .filter(Boolean)
          .join(' '),
        element: elementNames[def.defaultDamageType] ?? '',
        ammo:
          ammo === DestinyAmmunitionType.Primary
            ? 'primary'
            : ammo === DestinyAmmunitionType.Special
              ? 'special'
              : 'heavy',
        type: weaponTypes.find((t) => type.includes(t)) ?? type,
        perks: perks.map((p) => p.displayProperties.name),
        power: 0,
        tier: 0,
      } satisfies Weapon;
    } else if (bucket in armorSlotFor) {
      const slot = armorSlotFor[bucket];
      const set = defs.EquipableItemSet.getOptional(def.equippingBlock?.equipableItemSetHash ?? 0);
      picks.armor[slot] = {
        ...base,
        slot,
        text: exotic ? intrinsicText(defs, def) : '',
        stats: noStats(),
        set: set && {
          hash: set.hash,
          name: set.displayProperties.name,
          bonuses: filterMap(set.setPerks, (p): (Thing & { count: number }) | undefined => {
            const d = defs.SandboxPerk.getOptional(p.sandboxPerkHash)?.displayProperties;
            return d && { name: d.name, text: d.description, count: p.requiredSetCount };
          }),
        },
      } satisfies Armor;
    } else if (bucket === (BucketHashes.Subclass as number)) {
      picks.subclass = readSubclass(defs, def, i.socketOverrides ?? {});
    }
  }
  return picks;
}
