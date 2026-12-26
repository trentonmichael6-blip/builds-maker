import { Gun, Picks } from './gun-data';

const plain = (name: string) => name.replace(/^Enhanced /, '');

export interface CopyRank {
  /** Which of the listed pairs this copy can use, 0 is the top one */
  pair?: number;
  /** The best single main perk when it has no listed pair */
  perk?: string;
}

/** How a copy does against what people recommend. `options` is every perk the copy can switch to. */
export function rankCopy(options: string[], picks: Picks | undefined): CopyRank {
  if (!picks) {
    return {};
  }
  const has = new Set(options.map(plain));
  const pair = picks.pairs.findIndex(([a, b]) => has.has(a) && has.has(b));
  if (pair >= 0) {
    return { pair };
  }
  const liked = new Set(picks.pairs.flatMap(([a, b]) => [a, b]));
  const perk = [...liked]
    .filter((p) => has.has(p))
    .toSorted((a, b) => (picks.perks[b] ?? 0) - (picks.perks[a] ?? 0))[0];
  return { perk };
}

/** Higher is better. A listed pair beats any single perk. */
const points = (r: CopyRank) => (r.pair !== undefined ? 20 - r.pair : r.perk ? 5 : 0);
export const copyScore = (options: string[], gun: Gun) =>
  points(rankCopy(options, gun.pvp)) + points(rankCopy(options, gun.pve));

export function rankText(mode: string, r: CopyRank, picks: Picks) {
  if (r.pair !== undefined) {
    const [a, b] = picks.pairs[r.pair];
    return `${mode}: ${r.pair === 0 ? 'the top pair' : 'a listed pair'}, ${a} and ${b}`;
  }
  return r.perk ? `${mode}: one listed perk, ${r.perk}` : `${mode}: none of the listed perks`;
}
