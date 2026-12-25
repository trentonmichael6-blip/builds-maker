import { useLocalSetting } from 'app/utils/local-setting';

/** Loadout ID to a score from 1 to 100. */
export type Scores = Record<string, number>;
const noScores: Scores = {};

export const useScores = () => useLocalSetting<Scores>('bm-loadout-scores', noScores);
export const useSortByScore = () => useLocalSetting('bm-sort-by-score', false);

export const tiers = [
  { name: 'S', min: 90 },
  { name: 'A', min: 75 },
  { name: 'B', min: 60 },
  { name: 'C', min: 40 },
  { name: 'D', min: 1 },
] as const;

export function tierFor(score: number) {
  return tiers.find((t) => score >= t.min)?.name;
}
