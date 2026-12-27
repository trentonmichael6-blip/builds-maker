/** Finds things by name, small typos included. */

export const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** How many letters are wrong, missing, extra or swapped. Stops counting past `max`. */
export function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) {
    return max + 1;
  }
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    if (Math.min(...row) > max) {
      return max + 1;
    }
    before = last;
    last = row;
  }
  return last[b.length];
}

const allowed = (word: string) => (word.length < 4 ? 0 : word.length < 7 ? 1 : 2);

/** How well one typed word fits one word of a name. 0 means it doesn't. */
function fit(typed: string, word: string) {
  if (word === typed) {
    return 10;
  }
  if (word.startsWith(typed)) {
    return 8;
  }
  if (typed.length > 2 && word.includes(typed)) {
    return 5;
  }
  const max = allowed(typed);
  if (!max) {
    return 0;
  }
  // The start of a longer word counts, so "gjallrh" already finds Gjallarhorn
  const wrong = Math.min(
    typos(typed, word, max),
    ...(word.length > typed.length ? [typos(typed, word.slice(0, typed.length), max)] : []),
  );
  return wrong > max ? 0 : 4 - wrong;
}

export interface Findable {
  /** What it is called, already through `plain` */
  name: string;
  /** Other words that find it, already through `plain` */
  more?: string;
}

/** Higher is closer, 0 is no match. Every typed word has to fit somewhere. */
export function score(typed: string, { name, more }: Findable) {
  if (!typed) {
    return 0;
  }
  const names = name.split(' ');
  // "thelastword" and "the last word" are the same thing
  const joined = name.replaceAll(' ', '');
  const together = typed.replaceAll(' ', '');
  const others = more ? more.split(' ') : [];
  let total = 0;
  for (const word of typed.split(' ')) {
    const best = Math.max(0, ...names.map((n) => fit(word, n)));
    const other = best > 5 ? 0 : Math.max(0, ...others.map((o) => fit(word, o))) * 0.5;
    const top = Math.max(best, other);
    if (!top) {
      return joined.includes(together) && together.length > 3 ? 6 : 0;
    }
    total += top;
  }
  const average = total / typed.split(' ').length;
  return average + (name === typed ? 6 : name.startsWith(typed) ? 3 : 0) - names.length * 0.05;
}

/** The closest ones first. `close` is true when nothing had the words exactly as typed. */
export function search<T extends Findable>(typed: string, list: readonly T[], most: number) {
  const words = plain(typed);
  const found = list
    .map((item) => ({ item, points: score(words, item) }))
    .filter((x) => x.points > 0)
    .sort((a, b) => b.points - a.points);
  // When something fits well, drop what only looks a bit like it
  const good = found.some((x) => x.points >= 5) ? found.filter((x) => x.points >= 2.4) : found;
  return { items: good.slice(0, most).map((x) => x.item), best: found[0]?.points ?? 0 };
}
