import { Layout, Spot, layouts } from './draw';

/** What this browser remembers about how someone likes their thumbnails. */
export interface Saved {
  layout: Layout;
  right: boolean;
  caps: boolean;
  gear: boolean;
  outline: boolean;
  flip: boolean;
  /** 'build' is the build's own color */
  hot: string;
  /** Where they put their face, by layout and side */
  spots: Record<string, Spot>;
}

export const settingsKey = 'bm-thumbnail';
export const hotColors: [string, string][] = [
  ['build', "Build's color"],
  ['#ffd84a', 'Gold'],
  ['#73d5ca', 'Teal'],
  ['#ff5b4d', 'Red'],
];
export const spotKey = (s: Pick<Saved, 'layout' | 'right'>) =>
  `${s.layout}-${s.right ? 'right' : 'left'}`;

/** Browser storage can hold anything, so take only what makes sense. */
export function readSettings(raw: unknown): Saved {
  const s = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<keyof Saved, unknown>>;
  const on = (v: unknown, normal: boolean) => (typeof v === 'boolean' ? v : normal);
  const spots = Object.entries(typeof s.spots === 'object' && s.spots ? s.spots : {}).filter(
    (entry): entry is [string, Spot] => {
      const v = entry[1] as Partial<Spot> | null;
      return [v?.x, v?.y, v?.h].every((n) => Number.isFinite(n));
    },
  );
  return {
    layout: layouts.find((l) => l.id === s.layout)?.id ?? 'side',
    right: on(s.right, false),
    caps: on(s.caps, true),
    gear: on(s.gear, true),
    outline: on(s.outline, true),
    flip: on(s.flip, false),
    hot: hotColors.find(([c]) => c === s.hot)?.[0] ?? 'build',
    spots: Object.fromEntries(spots.slice(0, 6)),
  };
}
