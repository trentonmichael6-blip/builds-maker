export interface Honors {
  /** 1 to 5 */
  place?: number;
  /** The challenge it placed in */
  title?: string;
  /** 1 to 10, in halves */
  score?: number;
}

const ends = ['', 'st', 'nd', 'rd'];
export const ordinal = (n: number) => `${n}${ends[n] ?? 'th'}`;

const rows = (value: unknown) =>
  (Array.isArray(value) ? value : [value]).filter(
    (v): v is Record<string, unknown> => typeof v === 'object' && v !== null,
  );

/**
 * A build's best top 5 place and its best tested score. Builds that were never in a challenge
 * don't have these fields, so nothing about them is taken for granted.
 */
export function honors(build: object): Honors {
  const { top, tested } = build as { top?: unknown; tested?: unknown };
  const best = rows(top)
    .filter((t) => Number.isInteger(t.place) && Number(t.place) >= 1 && Number(t.place) <= 5)
    .sort((a, b) => Number(a.place) - Number(b.place))[0];
  const scores = rows(tested)
    .map((t) => t.score)
    .filter((s): s is number => typeof s === 'number' && s >= 1 && s <= 10);
  return {
    ...(best && { place: Number(best.place) }),
    ...(best && typeof best.title === 'string' && best.title && { title: best.title }),
    ...(scores.length > 0 && { score: Math.max(...scores) }),
  };
}

/** Short words for a picture: "2nd place" and "Tested: 8.5/10". */
export const markText = ({ place, score }: Honors) => [
  ...(place ? [`${ordinal(place)} place`] : []),
  ...(score ? [`Tested: ${score}/10`] : []),
];
