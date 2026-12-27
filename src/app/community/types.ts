import { type Expansion } from 'app/learn/expansions';
import { type Filled } from 'app/post/autofill';
import { RemixOf, Remixes } from 'app/remix/remix';
import { DestinyClass } from 'bungie-api-ts/destiny2';

export const modes = ['PvP', 'PvE', 'Raid', 'Dungeon', 'Gambit', 'Any'] as const;
export type Mode = (typeof modes)[number];

/** A loadout with nothing personal in it: item hashes only, never instance IDs. */
export interface SharedLoadout {
  equipped: { hash: number; socketOverrides?: { [socketIndex: number]: number } }[];
  mods: number[];
  exoticArmorHash?: number;
}

/** The roll to look for on an item, keyed by item hash. */
export interface Roll {
  perks?: number[];
  /** Armor base stats by stat hash */
  stats?: { [statHash: string]: number };
}
export interface Rolls {
  [itemHash: string]: Roll;
}

export interface BuildContent {
  title: string;
  mode: Mode;
  classType: DestinyClass;
  tags: string[];
  version: string;
  summary: string;
  howTo: string;
  why?: string;
  strengths?: string;
  weaknesses?: string;
  swaps?: string;
  video?: string;
  /** The main version: what to run today */
  loadout: SharedLoadout;
  /** The perfect version to grind toward */
  wishlist?: SharedLoadout;
  details: Rolls;
  wishlistDetails?: Rolls;
  /** For link previews: item names, and the path of a Bungie picture */
  gear?: string[];
  preview?: string;
}

export interface Votes {
  up: number;
  down: number;
  fun: number;
  comments: number;
  myVote: number;
  myFun: boolean;
}

/** Added up from real matches. Runs are PvE, decided ones have a winner. */
export interface BuildStats {
  matches: number;
  players: number;
  decided: number;
  wins: number;
  runs: number;
  clears: number;
  k: number;
  d: number;
  a: number;
}

export interface Build extends BuildContent, Votes {
  id: string;
  created: number;
  updated: number;
  author: { id: string; name: string; creator?: boolean; title?: string };
  hidden?: boolean;
  /** Titles of the weekly challenges it won */
  wins?: string[];
  /** Its places in the top 5 of a weekly challenge, best first */
  top?: { place: number; challenge: string; title: string }[];
  /** Only for the owner: its score in a week that has no video yet */
  score?: number;
  /** The newest challenge whose video it was tested in */
  tested?: { challenge: string; title: string; score: number | null };
  featured?: boolean;
  /** Easy to get and easy to play. The owner checked it. */
  beginner?: Beginner;
  stats?: BuildStats;
  /** What it was remixed from */
  remix?: RemixOf | { gone: true };
  remixes?: Remixes;
  /** Saved in this browser, not posted. */
  draft?: boolean;
  /** Drafts: fields that were filled in from the gear and not changed since. */
  auto?: (keyof Filled)[];
}

export interface Beginner {
  why: string;
  needs: Expansion[];
  free: boolean;
  /** An easier item, by item hash */
  swaps: { [itemHash: string]: string };
}

export interface Comment {
  id: string;
  parent: string | null;
  text: string;
  gone: boolean;
  hidden: boolean;
  created: number;
  up: number;
  down: number;
  myVote: number;
  author: { id: string; name: string; title?: string } | null;
}

export type Sort = 'popular' | 'best' | 'fun' | 'new' | 'results';
