import { bucketOf, weaponBuckets } from 'app/community/share-loadout';
import { Build, SharedLoadout } from 'app/community/types';
import { PublicDefs } from 'app/sign-in/lite-defs';
import { TierType } from 'bungie-api-ts/destiny2';
import { BucketHashes } from 'data/d2/generated-enums';
import { type CardContent, type CardItem } from './draw-card';
import { honors, markText } from './honors';

/** A perk, ability or mod. */
export interface Part {
  hash: number;
  name: string;
  icon?: string;
  count: number;
}
/** A weapon or an armor piece. */
export interface Piece {
  hash: number;
  name: string;
  type: string;
  icon?: string;
  shot?: string;
  exotic: boolean;
  /** The two perks people pick a gun for */
  traits: Part[];
  /** Barrel, magazine and the rest */
  parts: Part[];
  stats: { name: string; value: number }[];
}
export interface Parts {
  weapons: Piece[];
  exotic?: Piece;
  armor: Piece[];
  subclass?: Part;
  super?: Part;
  abilities: Part[];
  aspects: Part[];
  fragments: Part[];
  mods: Part[];
}

// Stat and tuning mods fill the list without saying anything about how a build plays
const dullMod =
  /^(?:[+-]|(?:Minor |Major )?(?:Weapons|Health|Class|Grenade|Super|Melee) Mod|.* Tuning$)/;

/** Everything a picture of a build shows, with names. Items that aren't known are left out. */
export function partsOf(
  defs: PublicDefs,
  build: Build,
  shared: SharedLoadout,
  wishlist: boolean,
): Parts {
  const rolls = (wishlist ? build.wishlistDetails : build.details) ?? {};
  const def = (hash: number) => defs.InventoryItem.getOptional(hash);
  const plugType = (hash: number) => def(hash)?.plug?.plugCategoryIdentifier ?? '';
  /** Named parts, with copies counted together */
  const parts = (hashes: number[]) => {
    const found = new Map<string, Part>();
    for (const hash of hashes) {
      const d = def(hash)?.displayProperties;
      const old = d?.name && found.get(d.name);
      if (old) {
        old.count++;
      } else if (d?.name) {
        found.set(d.name, { hash, name: d.name, icon: d.icon || undefined, count: 1 });
      }
    }
    return [...found.values()];
  };
  const piece = ({ hash, socketOverrides }: SharedLoadout['equipped'][number]): Piece => {
    const d = defs.InventoryItem.get(hash);
    const roll = rolls[hash];
    const perks = roll?.perks?.length
      ? roll.perks
      : d.itemType === 3
        ? Object.values(socketOverrides ?? {}).filter((h) =>
            /^(?:frames|barrels|magazines|origins)/.test(plugType(h)),
          )
        : [];
    const traits = perks.filter((h) => plugType(h) === 'frames');
    return {
      hash,
      name: d.displayProperties.name,
      type: d.itemTypeDisplayName ?? '',
      icon: d.displayProperties.icon || undefined,
      shot: d.screenshot || undefined,
      exotic: d.inventory?.tierType === TierType.Exotic,
      traits: parts(traits.length ? traits : perks),
      parts: traits.length ? parts(perks.filter((h) => !traits.includes(h))) : [],
      stats: Object.entries(roll?.stats ?? {})
        .map(([h, value]) => ({
          name: defs.Stat.getOptional(Number(h))?.displayProperties.name ?? '',
          value,
        }))
        .filter((s) => s.name)
        .sort((a, b) => b.value - a.value),
    };
  };

  const known = shared.equipped.filter((i) => def(i.hash));
  const weapons = weaponBuckets
    .map((b) => known.find((i) => bucketOf(defs, i.hash) === b))
    .filter((i) => i !== undefined)
    .map(piece);
  const armor = known.filter((i) => defs.InventoryItem.get(i.hash).itemType === 2).map(piece);
  const sub = known.find((i) => bucketOf(defs, i.hash) === (BucketHashes.Subclass as number));
  const plugs = Object.values(sub?.socketOverrides ?? {});
  const plugged = (...ends: string[]) =>
    parts(plugs.filter((h) => ends.some((e) => plugType(h).endsWith(e))));
  return {
    weapons,
    exotic: armor.find((a) => a.exotic),
    armor: armor.filter((a) => !a.exotic),
    subclass: sub && parts([sub.hash])[0],
    super: plugged('.supers')[0],
    abilities: plugged('.class_abilities', '.movement', '.melee', '.grenades'),
    aspects: plugged('.aspects'),
    fragments: plugged('.fragments'),
    mods: parts(shared.mods).filter((m) => !dullMod.test(m.name)),
  };
}

export const countText = (p: Part) => (p.count > 1 ? `${p.name} x${p.count}` : p.name);

export function cardFor(
  defs: PublicDefs,
  build: Build,
  shared: SharedLoadout,
  wishlist: boolean,
): CardContent {
  const p = partsOf(defs, build, shared, wishlist);
  const item = (i: Piece): CardItem => ({
    name: i.name,
    detail: i.type,
    icon: i.icon,
    exotic: i.exotic,
    perks: i.traits.slice(0, 3).map((t) => t.name),
  });
  return {
    title: build.title,
    version: wishlist ? 'Wishlist' : build.version,
    summary: build.summary,
    tags: [build.mode, ...build.tags],
    marks: markText(honors(build)),
    art: build.preview ?? p.weapons.find((w) => w.shot)?.shot,
    weapons: p.weapons.map(item),
    exotic: p.exotic && item(p.exotic),
    subclass: p.subclass && {
      name: p.subclass.name,
      icon: p.subclass.icon,
      detail: p.super?.name ?? 'Subclass',
    },
    mods: p.mods.map(countText),
    author: build.author.name,
    site: (window.location.origin + $PUBLIC_PATH).replace(/^https?:\/\/|\/$/g, ''),
  };
}

const classes = ['Titan', 'Hunter', 'Warlock'];
/** The same words as the server's previews: buildAlt in server/src/public/previews.js. */
export function cardAlt(build: Build, card: CardContent) {
  const gun = card.exotic ?? card.weapons.find((w) => w.exotic);
  const kind = [classes[build.classType] ?? 'Any class', build.mode !== 'Any' && build.mode]
    .filter(Boolean)
    .join(' ');
  return `${build.title} ${card.version}, ${kind} build${gun ? ` with ${gun.name}` : ''} by ${build.author.name.replace(/#\d{1,4}$/, '')}`;
}
