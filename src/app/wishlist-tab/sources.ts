import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { vendorName } from 'app/today/today';
import { weakMemoize } from 'app/utils/memoize';
import { TierType } from 'bungie-api-ts/destiny2';
import focusingOutputs from 'data/d2/focusing-item-outputs.json';
import { BucketHashes } from 'data/d2/generated-enums';
import missingSources from 'data/d2/missing-source-info';
import D2Sources from 'data/d2/source-info-v2';

export interface HowTo {
  title: string;
  steps: string[];
  /** The game's own wording, when it has any */
  gameText?: string;
  /** Vendors that list this item, or an engram that can focus into it */
  vendors: string[];
  /** We only know roughly where it comes from */
  unsure?: boolean;
}

// Shelves and menus inside other vendors that mean nothing on their own
const vagueVendors =
  /^(?:Legacy Gear|Focused Decoding|Weapons|Armor|Exotic Armor|Exotic Weapons|.*Exotic Focusing|Weekly: .*|.*Rewards|Exotic Engram|Legendary Engram)$/;

const vendorIndex = weakMemoize((defs: D2ManifestDefinitions) => {
  const index = new Map<number, Set<string>>();
  for (const v of Object.values(defs.Vendor.getAll())) {
    const name = vendorName(v.displayProperties?.name) ?? '';
    if (!name || vagueVendors.test(name)) {
      continue;
    }
    for (const { itemHash } of v.itemList ?? []) {
      const output = (focusingOutputs as Record<string, number>)[itemHash];
      for (const h of output ? [itemHash, output] : [itemHash]) {
        if (!index.has(h)) {
          index.set(h, new Set());
        }
        index.get(h)!.add(name);
      }
    }
  }
  return index;
});

const tagFor = (hash: number) =>
  Object.entries(missingSources).find(([, hashes]) => hashes.includes(hash))?.[0] ??
  Object.entries(D2Sources).find(([, s]) => s.itemHashes?.includes(hash))?.[0];

const tagText: Record<string, string> = {
  crucible: 'Crucible matches',
  gambit: 'Gambit matches',
  ironbanner: 'Iron Banner',
  trials: 'Trials of Osiris',
  strikes: 'Vanguard',
  vanguard: 'Vanguard',
  nightfall: 'Nightfall',
};

const randomDrop = 'It drops at random, so it can take a few matches.';

const play = (activity: string, extra: string[] = []) => ({
  title: `Play ${activity}`,
  steps: extra,
});

/** Turn the game's one-line source into something you can go do. */
export function plan(
  source: string,
  isExotic: boolean,
  isArmor: boolean,
): { title: string; steps: string[]; unsure?: boolean } | undefined {
  const quoted = /"([^"]+)"/.exec(source)?.[1];
  if (/exotic engrams|exotic armor focusing/i.test(source)) {
    return isArmor
      ? {
          title: 'Focus it at Master Rahool',
          steps: [
            'Bring an Exotic Engram and an Exotic Cipher to Master Rahool in the Tower.',
            'Open his focusing menu and pick this exact piece.',
            "If the page is locked, fill Rahool's reputation track once and reset it.",
            'Stats are random, so check each one against the roll you want.',
          ],
        }
      : {
          title: 'Open Exotic Engrams',
          steps: [
            'This is a rare world drop, so it can come from any Exotic Engram.',
            'Check Xûr on the weekend.',
          ],
        };
  }
  if (/glory|competitive/i.test(source)) {
    return play('Competitive Crucible', [
      'Queue for Competitive in the Crucible. Regular matches do not count.',
    ]);
  }
  if (/trials/i.test(source)) {
    return play('Trials of Osiris', ['Trials is only open on weekends.']);
  }
  if (/iron banner/i.test(source)) {
    return play('Iron Banner', ['Iron Banner is an event. Check the Director to see if it is on.']);
  }
  if (/gambit/i.test(source)) {
    return play('Gambit', [randomDrop]);
  }
  if (/crucible/i.test(source)) {
    return play('Crucible matches', [randomDrop]);
  }
  if (/\braid\b/i.test(source)) {
    return play(quoted ? `the ${quoted} raid` : 'the raid it comes from', [
      'You need a full fireteam of six for most raids.',
      'Check the encounter chests, since each one drops different gear.',
    ]);
  }
  if (/dungeon/i.test(source)) {
    return play(quoted ? `the ${quoted} dungeon` : 'the dungeon it comes from', [
      'Dungeons are made for one to three players.',
    ]);
  }
  if (/grandmaster/i.test(source)) {
    return play('Grandmaster Nightfalls');
  }
  if (/nightfall/i.test(source)) {
    return play('Nightfalls');
  }
  if (/strikes|vanguard/i.test(source)) {
    return play('Vanguard activities', ['It drops at random, so it can take a few runs.']);
  }
  const place = /exploring (.+?)\.?$/i.exec(source)?.[1];
  if (place) {
    return { title: `Explore ${place}`, steps: ['Do the activities and open chests there.'] };
  }
  if (/x[ûu]r/i.test(source)) {
    return { title: 'Buy it from Xûr', steps: ['He is around on weekends. His stock changes.'] };
  }
  if (/banshee/i.test(source)) {
    return { title: 'Rank up Banshee-44', steps: ['Turn in Gunsmith Engrams in the Tower.'] };
  }
  if (/legendary engram/i.test(source)) {
    return { title: 'Open Legendary Engrams', steps: [] };
  }
  if (/exotic archive|monument to lost lights/i.test(source)) {
    return { title: 'Buy it at the Exotic Archive', steps: ['The kiosk is in the Tower.'] };
  }
  if (/quest/i.test(source)) {
    return { title: quoted ? `Finish the quest "${quoted}"` : 'Finish its quest', steps: [] };
  }
  if (/season|episode|solstice|dawning|festival|guardian games|revelry|event/i.test(source)) {
    return {
      title: 'From a past season or event',
      steps: ['It may not be available right now. Check the vendors below.'],
      unsure: true,
    };
  }
  if (source) {
    const s = source.replace(/^(?:Source|Acquired from):? */i, '').replace(/\.$/, '');
    return { title: isExotic || s.length < 60 ? s : 'See the game text below', steps: [] };
  }
  return undefined;
}

export function howToGet(defs: D2ManifestDefinitions, hash: number): HowTo {
  const def = defs.InventoryItem.get(hash);
  const isArmor = def.itemType === 2;
  const isExotic = def.inventory?.tierType === TierType.Exotic;
  let gameText =
    (def.collectibleHash && defs.Collectible.getOptional(def.collectibleHash)?.sourceString) || '';
  if (/^Random Perks/i.test(gameText)) {
    gameText = ''; // says how it can't be reacquired, not where it drops
  }
  const vendors = [...(vendorIndex(defs).get(hash) ?? [])].slice(0, 6);
  const tag = gameText ? undefined : tagFor(hash);
  const p = plan(gameText || (tag ? (tagText[tag] ?? '') : ''), isExotic, isArmor);
  if (p) {
    return { ...p, gameText: gameText || undefined, vendors };
  }
  if (vendors.length) {
    return { title: `Check ${vendors[0]}`, steps: [], vendors };
  }
  return {
    title: "The game doesn't say where this drops",
    steps: ['Look it up on light.gg, or check the Vendors page for it.'],
    vendors,
    unsure: true,
  };
}

export const isWeaponOrArmorBucket = (hash: number) =>
  (
    [
      BucketHashes.KineticWeapons,
      BucketHashes.EnergyWeapons,
      BucketHashes.PowerWeapons,
      BucketHashes.Helmet,
      BucketHashes.Gauntlets,
      BucketHashes.ChestArmor,
      BucketHashes.LegArmor,
      BucketHashes.ClassArmor,
    ] as number[]
  ).includes(hash);
