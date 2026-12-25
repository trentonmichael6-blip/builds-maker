import { Build } from 'app/community/types';
import { tiers } from './scores';

/** Fewer votes than this and a build isn't ranked at all */
export const minVotes = 5;

/**
 * The share of upvotes we can be confident about (Wilson lower bound), from 0
 * to 1. Same math as "Best" on the server, in server/src/rank.js.
 */
export function confidence(up: number, down: number) {
  const n = up + down;
  if (!n) {
    return 0;
  }
  const z = 1.96;
  const p = up / n;
  return (
    (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  );
}

// Lower than the 1 to 100 scores, because confidence only gets near 1 with a lot of votes
const cutoffs = { S: 0.8, A: 0.65, B: 0.5, C: 0.3, D: 0 };
export type TierName = keyof typeof cutoffs;

export function communityTier(up: number, down: number): TierName | undefined {
  if (up + down < minVotes) {
    return undefined;
  }
  const c = confidence(up, down);
  return tiers.find((t) => c >= cutoffs[t.name])!.name;
}

export function rankBuilds(builds: readonly Build[]) {
  return Map.groupBy(
    builds.toSorted((a, b) => confidence(b.up, b.down) - confidence(a.up, a.down)),
    (b) => communityTier(b.up, b.down),
  );
}
