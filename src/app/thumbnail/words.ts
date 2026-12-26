/** The words on a thumbnail: what they start as, and how they fill a space. No drawing in here. */

export interface Word {
  text: string;
  hot: boolean;
}

const classNames = ['Titan', 'Hunter', 'Warlock'];

/** "Daybreak" alone says little, so short names get the class and "build" after them. */
export function startTitle(name: string, classType: number, wishlist: boolean) {
  const words = name.split(/\s+/).filter(Boolean);
  const has = (w: string) => words.some((x) => x.toLowerCase() === w.toLowerCase());
  const more = [wishlist ? 'Dream' : '', classNames[classType] ?? '', 'Build'];
  for (const w of words.length < 3 ? more : []) {
    if (w && !has(w)) {
      words.push(w);
    }
  }
  return words.join(' ');
}
/** The build's own name stands out at first. */
export const startHot = (name: string) => {
  const n = name.split(/\s+/).filter(Boolean).length;
  return n < 3 ? Array.from({ length: n }, (_, i) => i) : [];
};

export const splitWords = (title: string, hot: readonly number[], caps: boolean): Word[] =>
  title
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => ({ text: caps ? w.toLocaleUpperCase() : w, hot: hot.includes(i) }));

export interface Fitted {
  lines: Word[][];
  size: number;
}

/**
 * Break words into lines so they come out as big as the space allows. `measure` gives the width of
 * a text at size 100. A line is `lineHeight` times its size, and `max` keeps one short word from
 * getting silly.
 */
export function fitWords(
  measure: (s: string) => number,
  words: Word[],
  width: number,
  height: number,
  { lineHeight = 0.98, maxLines = 4, max = 330 } = {},
): Fitted {
  let best: Fitted = { lines: [], size: 0 };
  const widths = words.map((w) => measure(w.text) / 100);
  const space = measure(' ') / 100;
  // The widest line decides, so try every width a line could have
  for (let count = 1; count <= Math.min(maxLines, words.length); count++) {
    const lines = evenLines(widths, space, count);
    const widest = Math.max(
      ...lines.map(([a, b]) => widths.slice(a, b).reduce((x, y) => x + y, 0) + space * (b - a - 1)),
    );
    const size = Math.min(max, width / widest, height / (count * lineHeight));
    // A bigger size wins. When it's close, fewer lines read faster.
    if (size > best.size * 1.04) {
      best = { lines: lines.map(([a, b]) => words.slice(a, b)), size: Math.floor(size) };
    }
  }
  return best;
}

/** Split into `count` lines with the widest one as narrow as possible. Gives [from, to) pairs. */
function evenLines(widths: number[], space: number, count: number): [number, number][] {
  const n = widths.length;
  const line = (a: number, b: number) => {
    let w = -space;
    for (let i = a; i < b; i++) {
      w += widths[i] + space;
    }
    return w;
  };
  // cost[k][i]: the first i words on k lines
  const cost = Array.from({ length: count + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const from = Array.from({ length: count + 1 }, () => new Array<number>(n + 1).fill(0));
  cost[0][0] = 0;
  for (let k = 1; k <= count; k++) {
    for (let i = k; i <= n; i++) {
      for (let j = k - 1; j < i; j++) {
        const c = Math.max(cost[k - 1][j], line(j, i));
        if (c < cost[k][i]) {
          cost[k][i] = c;
          from[k][i] = j;
        }
      }
    }
  }
  const out: [number, number][] = [];
  for (let k = count, i = n; k > 0; k--) {
    out.unshift([from[k][i], i]);
    i = from[k][i];
  }
  return out;
}

/** YouTube turns down pictures over 2 MB. */
export const YOUTUBE_LIMIT = 2_000_000;

export const sizeText = (bytes: number) =>
  bytes >= 1_000_000
    ? `${(bytes / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1000))} KB`;
