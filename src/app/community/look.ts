import { PublicDefs } from 'app/sign-in/lite-defs';
import { armorBuckets, bucketOf, weaponBuckets } from './share-loadout';
import { Build } from './types';

const colors = {
  Solar: '#f0631e',
  Arc: '#79d4ea',
  Void: '#a578d6',
  Stasis: '#4f86ee',
  Strand: '#36cf66',
  Prismatic: '#ee8fc6',
};
type Element = keyof typeof colors;

const subclasses: Record<string, Element> = {
  Gunslinger: 'Solar',
  Sunbreaker: 'Solar',
  Dawnblade: 'Solar',
  Arcstrider: 'Arc',
  Striker: 'Arc',
  Stormcaller: 'Arc',
  Nightstalker: 'Void',
  Sentinel: 'Void',
  Voidwalker: 'Void',
  Revenant: 'Stasis',
  Behemoth: 'Stasis',
  Shadebinder: 'Stasis',
  Threadrunner: 'Strand',
  Berserker: 'Strand',
  Broodweaver: 'Strand',
};

/** The build's subclass color, from the subclass itself or else its tags. */
export function buildColor(defs: PublicDefs, b: Build) {
  for (const { hash } of b.loadout.equipped) {
    const name = defs.InventoryItem.getOptional(hash)?.displayProperties.name ?? '';
    const element = name.startsWith('Prismatic') ? 'Prismatic' : subclasses[name];
    if (element) {
      return colors[element];
    }
  }
  const tag = b.tags.find((x): x is Element => x in colors);
  return tag ? colors[tag] : '#79d5c8';
}

/** Bungie's big picture of the first gun that has one. */
export function buildArt(defs: PublicDefs, b: Build) {
  const shot = (hash?: number) =>
    (hash !== undefined && defs.InventoryItem.getOptional(hash)?.screenshot) || undefined;
  return (
    b.preview ??
    weaponBuckets
      .map((bucket) =>
        shot(b.loadout.equipped.find((i) => bucketOf(defs, i.hash) === bucket)?.hash),
      )
      .find(Boolean)
  );
}

/** How many of a build's weapons and armor pieces you have a copy of. */
export function owned(defs: PublicDefs, b: Build, have: ReadonlySet<number>) {
  const gear = b.loadout.equipped.filter((i) =>
    [...weaponBuckets, ...armorBuckets].includes(bucketOf(defs, i.hash)),
  );
  return { have: gear.filter((i) => have.has(i.hash)).length, of: gear.length };
}
