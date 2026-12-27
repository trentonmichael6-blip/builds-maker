/**
 * Short fingerprints of the parts of Bungie's data that the beginner pages explain. When one changes,
 * the pages about it are marked for another look. lite-manifest.mjs publishes them as lite/basics.json.
 */
import { createHash } from 'node:crypto';

const print = (rows) =>
  createHash('sha256').update(JSON.stringify(rows.toSorted())).digest('hex').slice(0, 10);
const shown = (t) => Object.values(t).map((d) => d.displayProperties ?? {});
const text = (p) => `${p.name}: ${p.description}`;
const STATS = ['Weapons', 'Health', 'Class', 'Grenade', 'Super', 'Melee'];

/** @param tables Bungie's Stat, Trait and Season tables, and every item */
export const basics = ({ stats, traits, seasons, items }) => ({
  stats: print(
    shown(stats)
      .filter((p) => STATS.includes(p.name))
      .map(text),
  ),
  subclasses: print(
    Object.values(items)
      .filter((d) => d.itemType === 16)
      .map((d) => `${d.displayProperties.name} ${d.classType}`),
  ),
  words: print(
    shown(traits)
      .filter((p) => p.name && p.description)
      .map(text),
  ),
  seasons: print(shown(seasons).map((p) => p.name ?? '')),
});
