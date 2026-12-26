import { Title } from './client';

/** Words that say nothing about which idea it is */
const plain = new Set(
  'a an and build builds but for full in is it just make me my no of on only or play run the this to try use using with you your'.split(
    ' ',
  ),
);

/** Same rule as the server: capitals, spaces and marks don't make a new idea. */
export const sameAs = (title: string) =>
  title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
/** "shotguns" and "shotgun" count as one word. */
const wordsIn = (key: string) => [
  ...new Set(
    key
      .split(' ')
      .filter((w) => w && !plain.has(w))
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)),
  ),
];

/** Up to three ideas that look like this one, closest first. An exact repeat comes alone. */
export function similar(typed: string, titles: readonly Title[]) {
  const key = sameAs(typed);
  if (key.length < 3) {
    return { same: undefined, close: [] };
  }
  const same = titles.find((t) => sameAs(t.title) === key);
  const words = wordsIn(key);
  const close =
    same || !words.length
      ? []
      : titles
          .map((t) => {
            const other = wordsIn(sameAs(t.title));
            const shared = words.filter((w) => other.includes(w)).length;
            return { t, score: shared / Math.max(1, Math.min(words.length, other.length)) };
          })
          .filter((x) => x.score >= 0.5)
          .sort((a, b) => b.score - a.score || b.t.votes - a.t.votes)
          .slice(0, 3)
          .map((x) => x.t);
  return { same, close };
}

/** The ID in a pasted build address, or the ID itself. The server reads it the same way. */
export const buildIn = (typed: string) =>
  /(?:^|\/)(?:builds|show)\/(\w{1,32})(?:[/?#]|$)/.exec(typed.trim())?.[1] ??
  /^\w{1,32}$/.exec(typed.trim())?.[0];
