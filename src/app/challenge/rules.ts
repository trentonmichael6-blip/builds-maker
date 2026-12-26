import { Picks } from 'app/build-finder/engine';
import { SharedLoadout } from 'app/community/types';
import { nextWeeklyReset } from 'app/today/today';
import { Challenge, ChallengeInfo } from './client';

export const WEEK = 7 * 86_400_000;

const elements = ['arc', 'solar', 'void', 'stasis', 'strand'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Extra rules the server can check. Same keys as server/src/challenge.js. */
export const twists: { key: string; name: string; text: string }[] = [
  { key: 'noExoticArmor', name: 'No exotic armor', text: 'No exotic armor' },
  { key: 'noExoticGun', name: 'No exotic guns', text: 'No exotic guns' },
  ...elements.map((e) => ({
    key: `only:${e}`,
    name: `Only ${cap(e)}`,
    text: `${cap(e)} subclass, and ${cap(e)} guns in the Energy and Power slots`,
  })),
];
export const twistText = (key: string) => twists.find((t) => t.key === key)?.text ?? key;

export interface Choice {
  hash: number;
  name: string;
  exotic: boolean;
  /** Undefined for armor */
  gun?: { slot: string; element: string };
}

/** The guns and the exotic armor out of a random build, to pick the week's item from. */
export const choicesIn = (picks: Picks): Choice[] => [
  ...Object.values(picks.weapons).map((w) => ({
    hash: w.hash,
    name: w.name,
    exotic: w.exotic,
    gun: { slot: w.slot, element: w.element },
  })),
  ...Object.values(picks.armor)
    .filter((a) => a.exotic)
    .map((a) => ({ hash: a.hash, name: a.name, exotic: true })),
];

/** Twists that don't rule out the item everyone has to use. */
export const fairTwists = (c: Choice) =>
  twists
    .map((t) => t.key)
    .filter(
      (key) =>
        !(key === 'noExoticArmor' && !c.gun) &&
        !(key === 'noExoticGun' && c.gun && c.exotic) &&
        !(
          key.startsWith('only:') &&
          c.gun &&
          c.gun.slot !== 'kinetic' &&
          key !== `only:${c.gun.element}`
        ),
    );

export const hasItems = (c: Pick<Challenge, 'items'>, loadout: SharedLoadout) =>
  c.items.every((i) => loadout.equipped.some((e) => i.hashes.includes(e.hash)));

export const thisWeek = (now: number) => nextWeeklyReset(now) - WEEK;

/** The weeks from this one on that have no challenge yet. `editing` keeps its own week. */
export function openWeeks(
  info: Pick<ChallengeInfo, 'now' | 'current' | 'planned'>,
  editing?: string,
) {
  const taken = new Set(
    [...(info.current ? [info.current] : []), ...(info.planned ?? [])]
      .filter((c) => c.id !== editing)
      .map((c) => c.starts),
  );
  return Array.from({ length: 13 }, (_, i) => thisWeek(info.now) + i * WEEK).filter(
    (w) => !taken.has(w),
  );
}
export const weekName = (at: number) =>
  new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** "3d 4h", "4h 12m", "12m" and "1m" for the last seconds. */
export function countdown(ms: number) {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  const [d, h] = [Math.floor(m / 1440), Math.floor((m % 1440) / 60)];
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}

export const howItWorks =
  "One point for each upvote and one for each Fun vote your build gets after you enter. Your own votes never count. The 5 builds with the most points place. On a tie, more upvotes goes first, then whoever entered first. Builds with no points don't place.";
