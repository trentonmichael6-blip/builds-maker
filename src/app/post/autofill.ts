/**
 * Fills in a post from the gear in it. Every line here is a fact about the items, or
 * the person's own loadout notes. It never says a build is good.
 */
import {
  Picks,
  activeSets,
  explain,
  goodPerks,
  moving,
  reachOf,
  shared,
} from 'app/build-finder/engine';
import { Mode } from 'app/community/types';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import { splitVersion } from './version';

export interface Filled {
  title: string;
  version: string;
  mode: Mode;
  tags: string;
  summary: string;
  howTo: string;
  why: string;
}

const classNames: Partial<Record<DestinyClass, string>> = {
  [DestinyClass.Titan]: 'Titan',
  [DestinyClass.Hunter]: 'Hunter',
  [DestinyClass.Warlock]: 'Warlock',
};
const cap = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
const list = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

// The first one that shows up wins, so the narrow ones go first
const modeWords: [Mode, RegExp][] = [
  ['Raid', /\braids?\b/i],
  ['Dungeon', /\bdungeons?\b/i],
  ['Gambit', /\bgambit\b/i],
  ['PvP', /\b(?:pvp|crucible|trials|iron banner|competitive|comp|duels?|6v6|3v3)\b/i],
  ['PvE', /\b(?:pve|nightfalls?|grandmasters?|gms?|strikes?|onslaught|solo ops|portal)\b/i],
];

export function guessMode(name: string, notes: string, picks: Picks): Mode {
  const tags = (notes.match(/#\w+/g) ?? []).map((t) => t.slice(1)).join(' ');
  for (const text of [tags, name, notes]) {
    const mode = modeWords.find(([, match]) => match.test(text))?.[0];
    if (mode) {
      return mode;
    }
  }
  const guns = Object.values(picks.weapons);
  const count = (mode: 'PvP' | 'PvE') => guns.reduce((n, w) => n + goodPerks(w, mode).length, 0);
  const lean = count('PvP') - count('PvE');
  return lean >= 2 ? 'PvP' : lean <= -2 ? 'PvE' : 'Any';
}

/** Loadout notes as sentences, without hashtags or a short code like "DB-P31" at the front. */
export function noteSteps(notes: string) {
  return notes
    .replace(/#\w+/g, ' ')
    .replace(/^\s*[A-Z]{2,4}-[A-Z\d]{1,5}\b/, '')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((x) =>
      x
        .replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((x) => /[a-z]/i.test(x));
}

/** "#BadJuju" becomes "Bad Juju". Leaves out what the class and activity already say. */
const noteTags = (notes: string) =>
  (notes.match(/#\w+/g) ?? [])
    .map((t) => t.slice(1))
    .filter((t) => !/^(?:hunter|titan|warlock|pv[pe]|raid|dungeon|gambit|\d+)$/i.test(t))
    .map((t) => t.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'));

export function guessTags(picks: Picks, notes: string) {
  const { primary, exotic } = mainPieces(picks);
  const things = moving(picks);
  // Verbs that two or more parts of the build share
  const verbs = new Map<string, number>();
  for (const [i, a] of things.entries()) {
    for (const b of things.slice(i + 1)) {
      for (const k of shared(a, b)) {
        if (k.weight >= 2.5) {
          verbs.set(k.key, (verbs.get(k.key) ?? 0) + 1);
        }
      }
    }
  }
  const topVerbs = [...verbs].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const mine = noteTags(notes);
  const out: string[] = [];
  for (const tag of [
    cap(picks.subclass?.subclass.element ?? ''),
    cap(primary?.type ?? ''),
    exotic?.name ?? '',
    activeSets(picks.armor).at(-1)?.set ?? '',
    ...topVerbs.slice(0, 1),
    ...mine,
    ...topVerbs.slice(1),
  ]) {
    // The same rules the server has for a tag
    const t = tag.replace(/[^\w' -]/g, '').trim();
    const same = (x: string) => x.toLowerCase().replace(/\W/g, '');
    if (t && t.length <= 24 && !out.some((x) => same(x).includes(same(t)))) {
      out.push(t);
    }
  }
  return out.slice(0, 6);
}

function mainPieces(picks: Picks) {
  const { kinetic, energy, power } = picks.weapons;
  const small = [kinetic, energy].filter((w) => w !== undefined);
  const primary = small.find((w) => w.ammo === 'primary') ?? small[0];
  const special = small.find((w) => w !== primary);
  const exotic =
    Object.values(picks.armor).find((a) => a.exotic) ?? [...small, power].find((w) => w?.exotic);
  return { primary, special, power, exotic };
}

const where = { close: 'up close', mid: 'at mid range', long: 'at long range' };

/** Plain steps from what the gear does. A place to start writing, not a guide. */
export function gearSteps(picks: Picks) {
  const { primary, special, power } = mainPieces(picks);
  const steps: string[] = [];
  if (primary) {
    steps.push(`Use ${primary.name} ${where[reachOf(primary)]}.`);
  }
  if (special) {
    steps.push(`Swap to ${special.name} ${where[reachOf(special)]}.`);
  }
  const plugs = Object.values(picks.subclass?.plugs ?? {});
  const role = (r: string) => plugs.find((p) => p.role === r)?.name;
  const abilities = [role('grenade'), role('melee'), role('classAbility')].filter(
    (x) => x !== undefined,
  );
  if (abilities.length) {
    steps.push(`Your abilities are ${list(abilities)}.`);
  }
  const top = role('super');
  if (top && power) {
    steps.push(`${top} is your Super and ${power.name} is your heavy.`);
  } else if (top || power) {
    steps.push(top ? `${top} is your Super.` : `${power!.name} is your heavy.`);
  }
  return steps;
}

export function autofill(
  picks: Picks,
  {
    name,
    notes,
    classType,
    mode,
  }: { name: string; notes: string; classType: DestinyClass; mode?: Mode },
): Filled {
  const { title, version } = splitVersion(name);
  const { primary, special, exotic } = mainPieces(picks);
  const kind = mode ?? guessMode(name, notes, picks);
  const said = noteSteps(notes);
  const steps = said.length ? said : gearSteps(picks);
  const gear = [
    ...new Set([primary?.name, special?.name, exotic?.name].filter((x) => x !== undefined)),
  ];
  const words = [
    cap(picks.subclass?.subclass.element ?? ''),
    classNames[classType],
    kind === 'Any' ? '' : kind,
    'build',
  ]
    .filter(Boolean)
    .join(' ');
  const summary = `${words}${gear.length ? ` with ${list(gear)}` : ''}.`;
  return {
    title: title.slice(0, 60),
    version: version ?? '1.0',
    mode: kind,
    tags: guessTags(picks, notes).join(', '),
    summary: (summary.charAt(0).toUpperCase() + summary.slice(1)).slice(0, 240),
    howTo: steps
      .map((s, i) => `${i + 1}. ${s}`)
      .join('\n')
      .slice(0, 6000),
    why: explain(picks).join('\n').slice(0, 3000),
  };
}
