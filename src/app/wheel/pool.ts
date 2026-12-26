import { Choice, fairTwists, twistText } from 'app/challenge/rules';
import type { WheelRule } from './client';

/** One row of /lite/exotics.json. scripts/lite-exotics.mjs makes it and describes every field. */
export interface Exotic {
  name: string;
  hashes: number[];
  kind: 'weapon' | 'armor';
  cls?: number;
  type: string;
  slot: string;
  element?: string;
  ammo?: string;
  slug?: string;
  icon: string;
  shot?: string;
  needs?: string[];
}

export interface Filters {
  /** '' for any class, or '0' Titan, '1' Hunter, '2' Warlock */
  cls: string;
  kind: '' | 'weapon' | 'armor';
  owned: boolean;
  fresh: boolean;
}
export const everything: Filters = { cls: '', kind: '', owned: false, fresh: false };

/** What the wheel can land on. A class keeps its own armor and every gun it can use. */
export const poolOf = (
  list: Exotic[],
  f: Filters,
  owned: ReadonlySet<number>,
  used: ReadonlySet<number>,
) =>
  list.filter(
    (x) =>
      (!f.kind || x.kind === f.kind) &&
      (!f.cls || x.cls === undefined || String(x.cls) === f.cls) &&
      (!f.owned || x.hashes.some((h) => owned.has(h))) &&
      (!f.fresh || !x.hashes.some((h) => used.has(h))),
  );

export const choiceOf = (x: Exotic): Choice => ({
  hash: x.hashes[0],
  name: x.name,
  exotic: true,
  ...(x.kind === 'weapon' && {
    gun: { slot: x.slot, element: (x.element ?? '').toLowerCase() },
  }),
});

/** How a written rule can name each topic in Exotic.needs. */
const topics: Record<string, RegExp> = {
  super: /\bsupers?\b/i,
  grenade: /\bgrenades?\b(?! launcher)/i,
  melee: /\bmelees?\b/i,
  jump: /\b(?:jump|airborne|(?:leave|off) the ground)/i,
  class: /\b(?:class abilit|dodg|barricade|rifts?\b)/i,
  sprint: /\bsprint/i,
  slide: /\bslid(?:e|ing)/i,
  aim: /\baim/i,
  crouch: /\bcrouch/i,
  finisher: /\bfinisher/i,
};
const elements = ['arc', 'solar', 'void', 'stasis', 'strand'];
const guns =
  /\b(auto rifle|hand cannon|pulse rifle|scout rifle|sidearm|submachine gun|combat bow|bow|(?:linear )?fusion rifle|shotgun|sniper rifle|trace rifle|glaive|grenade launcher|machine gun|rocket launcher|sword)s?\b/gi;
const gunNames = (s: string) => [...s.matchAll(guns)].map((m) => m[1].toLowerCase());
const ammoNames = (s: string) =>
  [...s.matchAll(/\b(primary|special|heavy)\b/gi)].map((m) => m[1].toLowerCase());
const sameGun = (a: string, b: string) => a === b || a.replace('combat ', '') === b;

/**
 * Can someone still use this exotic with this rule? Rules the site checks have to allow the item
 * itself. Rules in words are read as well as words can be: "No super" is out for an exotic that is
 * all about its super. When in doubt the rule stays off the wheel, there are plenty more.
 */
export function ruleFits(x: Exotic, { text, twist }: WheelRule) {
  const needs = x.needs ?? [];
  if (twist) {
    const about = elements.filter((e) => needs.includes(e));
    const only = twist.startsWith('only:') && twist.slice(5);
    if (
      !fairTwists(choiceOf(x)).includes(twist) ||
      (only && x.kind === 'armor' && about.length > 0 && !about.includes(only))
    ) {
      return false;
    }
  }
  const type = x.type.toLowerCase();
  const named = gunNames(text);
  const ammo = ammoNames(text);
  if (/\b(?:no|not|never|without|don'?t|zero|skip)\b/i.test(text)) {
    return !(
      Object.keys(topics).some((t) => needs.includes(t) && topics[t].test(text)) ||
      (x.kind === 'weapon' && named.some((g) => sameGun(type, g))) ||
      (/\bexotics?\b/i.test(text) && !/\bexotic (?:gun|weapon|armou?r)/i.test(text)) ||
      (x.kind === 'weapon'
        ? /\bexotic (?:gun|weapon)/i.test(text) ||
          new RegExp(`\\b${x.slot}\\b`, 'i').test(text) ||
          ammo.includes(x.ammo ?? '')
        : /\bexotic armou?r/i.test(text))
    );
  }
  return !(
    x.kind === 'weapon' &&
    /\bonly\b/i.test(text) &&
    ((named.length > 0 && !named.some((g) => sameGun(type, g))) ||
      (ammo.length > 0 && !ammo.includes(x.ammo ?? '')))
  );
}

export const fairRules = (x: Exotic, rules: WheelRule[]) => rules.filter((r) => ruleFits(x, r));

/** The most the owner's own words can be, so the rule still fits in front of them. */
const trustText = (rule: WheelRule) =>
  `This week's extra rule: ${rule.text}. The site can't check this one, so it's on trust.`;
export const wordsLeft = (rule?: WheelRule) =>
  600 - (rule && !rule.twist ? trustText(rule).length + 2 : 0);

/** A rule as a challenge stores it: a twist the server checks, or a line in the rules. */
export const planRule = (rule: WheelRule | undefined, words: string) => ({
  twists: rule?.twist ? [rule.twist] : [],
  rules: [rule && !rule.twist && trustText(rule), words.trim()].filter(Boolean).join('\n\n'),
});

/** What a checked rule asks for, when its own words don't already say it. */
export const checkText = ({ text, twist }: WheelRule) => {
  const means = twist && twistText(twist);
  return means && means !== text ? means : undefined;
};

export interface PastSpin {
  name: string;
  hash: number;
  rule?: string;
}
export interface Saved {
  filters: Filters;
  /** Spin a rule after the exotic */
  rules: boolean;
  /** Newest first */
  spins: PastSpin[];
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** What this browser remembers, without anything that can't be right. */
export function readSaved(stored: unknown): Saved {
  const s = isObject(stored) ? stored : {};
  const f = isObject(s.filters) ? s.filters : {};
  return {
    filters: {
      cls: ['0', '1', '2'].includes(f.cls as string) ? (f.cls as string) : everything.cls,
      kind: f.kind === 'weapon' || f.kind === 'armor' ? f.kind : everything.kind,
      owned: f.owned === true,
      fresh: typeof f.fresh === 'boolean' ? f.fresh : everything.fresh,
    },
    rules: s.rules === true,
    spins: (Array.isArray(s.spins) ? (s.spins as unknown[]) : []).filter(
      (x): x is Record<string, unknown> & PastSpin =>
        isObject(x) &&
        typeof x.name === 'string' &&
        typeof x.hash === 'number' &&
        (x.rule === undefined || typeof x.rule === 'string'),
    ),
  };
}
