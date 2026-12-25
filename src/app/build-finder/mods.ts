/**
 * Picks armor mods. Every mod is one the player has unlocked, and each is only
 * kept if DIM's own mod checker can place it with the energy the armor has now.
 */
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { DimItem, PluggableInventoryItemDefinition } from 'app/inventory/item-types';
import { inGameArmorEnergyRules } from 'app/loadout-builder/types';
import { fitMostMods } from 'app/loadout/mod-assignment-utils';
import { getModExclusionGroup, mapToNonReducedModCostVariant } from 'app/loadout/mod-utils';
import { compareBy } from 'app/utils/comparators';
import {
  ArmorSlot,
  BuildMode,
  Picks,
  Stats,
  addStats,
  armorSlots,
  keysOf,
  moving,
  noStats,
  statNames,
  statWeights,
  subclassStats,
  totalValue,
} from './engine';

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Mod names worth trying for each piece, in order. Each comes from what the build
 * does. An inner list is alternatives: only the first that fits is used.
 */
export function wantedMods(picks: Picks, mode: BuildMode): Record<ArmorSlot, string[][]> {
  const about = moving(picks).filter((t) => !Object.values(picks.weapons).some((w) => w === t));
  const uses = (key: string) => about.filter((t) => keysOf(t).has(key)).length > 1;
  const guns = [picks.weapons.kinetic, picks.weapons.energy].filter((w) => w !== undefined);
  guns.sort(compareBy((w) => (w.ammo === 'primary' ? 0 : 1)));
  const sub = picks.subclass?.subclass.element;
  // Harmonic mods cover whatever element your subclass is, and usually cost less
  const forElement = (element: string, suffix: string, prefix = '') => [
    ...(element === sub ? [`${prefix}Harmonic ${suffix}`] : []),
    `${prefix}${title(element)} ${suffix}`,
  ];
  const forGuns = (suffix: string, prefix = '') =>
    guns.map((w) => forElement(w.element, suffix, prefix));
  const heavy = picks.weapons.power;
  if (mode === 'PvP') {
    return {
      helmet: [...forGuns('Targeting'), ['Special Ammo Finder']],
      arms: [...forGuns('Dexterity'), ...forGuns('Loader')],
      chest: forGuns('Aim', 'Unflinching '),
      legs: [['Better Already'], ['Recuperation'], ['Insulation']],
      classItem: [
        ['Reaper'],
        ...(uses('melee') ? [['Outreach']] : []),
        ['Bomber'],
        ['Powerful Attraction'],
      ],
    };
  }
  const surge = heavy ?? guns[0];
  return {
    helmet: [
      ...forGuns('Siphon'),
      ...(uses('grenades') ? [['Ashes to Assets']] : []),
      ...(uses('melee') ? [['Hands-On']] : []),
      ['Heavy Ammo Finder'],
      ['Special Ammo Finder'],
    ],
    arms: [
      ...(uses('grenades') ? [['Firepower']] : []),
      ...(uses('melee') ? [['Heavy Handed']] : []),
      ...forGuns('Loader'),
    ],
    chest: [['Concussive Dampener'], ['Melee Damage Resistance'], ['Charged Up']],
    legs: [
      ...(surge ? [forElement(surge.element, 'Weapon Surge')] : []),
      ['Recuperation'],
      [uses('melee') ? 'Invigoration' : 'Innervation'],
    ],
    classItem: [
      ['Reaper'],
      ['Time Dilation'],
      [uses('melee') ? 'Outreach' : 'Bomber'],
      ['Powerful Attraction'],
    ],
  };
}

export function pickMods(
  defs: D2ManifestDefinitions,
  picks: Picks,
  items: DimItem[],
  mode: BuildMode,
  unlocked: Set<number>,
): PluggableInventoryItemDefinition[] {
  const armor = armorSlots.flatMap((slot) => {
    const piece = picks.armor[slot];
    const item = piece && items.find((i) => i.id === piece.id);
    return item ? [{ slot, item }] : [];
  });
  const all = armor.map((a) => a.item);
  if (!all.length) {
    return [];
  }
  /** Unlocked mods a piece can hold, cheapest first */
  const available = new Map(
    armor.map(({ slot, item }) => [
      slot,
      [
        ...new Map(
          (item.sockets?.allSockets ?? [])
            .flatMap((s) => s.plugSet?.plugs ?? [])
            .filter(
              (p) =>
                unlocked.has(p.plugDef.hash) &&
                p.plugDef.plug.plugCategoryIdentifier.startsWith('enhancements.v2_'),
            )
            .map((p) => [p.plugDef.hash, p.plugDef]),
        ).values(),
      ].sort(compareBy((p) => p.plug.energyCost?.energyCost ?? 0)),
    ]),
  );

  const mods: PluggableInventoryItemDefinition[] = [];
  const tryAdd = (mod: PluggableInventoryItemDefinition | undefined) => {
    if (!mod) {
      return false;
    }
    const planned = [...mods, mod];
    const r = fitMostMods({
      defs,
      items: all,
      plannedMods: planned,
      armorEnergyRules: inGameArmorEnergyRules,
    });
    const fits =
      !r.unassignedMods.length &&
      !r.invalidMods.length &&
      all.every((i) => {
        const e = r.resultingItemEnergies[i.id];
        return !e || e.energyUsed <= (i.energy?.energyCapacity ?? 0);
      });
    if (fits) {
      mods.push(mod);
    }
    return fits;
  };

  // Stat mods first: one per piece, wherever the points still count
  const weights = statWeights(mode, moving(picks));
  let stats = Object.values(picks.armor).reduce(
    (sum, a) => addStats(sum, a.stats),
    subclassStats(picks.subclass),
  );
  const general = available
    .values()
    .next()
    .value!.filter((p) => p.plug.plugCategoryIdentifier === 'enhancements.v2_general')
    .flatMap((mod) => {
      const gain = statMod(mod.displayProperties.name);
      return gain ? [{ mod, gain }] : [];
    });
  for (const _piece of all) {
    const now = totalValue(stats, weights);
    const order = general
      .map((g) => ({ ...g, worth: totalValue(addStats(stats, g.gain), weights) - now }))
      .filter((g) => g.worth > 0)
      .sort((a, b) => b.worth - a.worth);
    const added = order.find((g) => tryAdd(g.mod));
    if (!added) {
      break;
    }
    stats = addStats(stats, added.gain);
  }

  const wanted = wantedMods(picks, mode);
  for (const { slot } of armor) {
    const names = new Set<string>();
    const groups = new Set<string>();
    for (const choices of wanted[slot]) {
      for (const name of choices) {
        const mod = available.get(slot)!.find((p) => p.displayProperties.name === name);
        const group = mod && getModExclusionGroup(mod);
        if (names.has(name)) {
          break; // already on, so two guns share it
        }
        if (!(group && groups.has(group)) && tryAdd(mod)) {
          names.add(name);
          if (group) {
            groups.add(group);
          }
          break;
        }
      }
    }
  }
  return mods;
}

/** What "Weapons Mod" or "Minor Weapons Mod" adds. */
export function statMod(name: string): Stats | undefined {
  const m = /^(Minor )?(\w+) Mod$/.exec(name);
  const stat = m && statNames.find((s) => s === m[2].toLowerCase());
  return stat ? { ...noStats(), [stat]: m[1] ? 5 : 10 } : undefined;
}

export const loadoutModHashes = (mods: PluggableInventoryItemDefinition[]) =>
  mods.map((m) => mapToNonReducedModCostVariant(m.hash));
