import { Entry } from './client';

export const day = (at: number) =>
  new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const total = (e: { up: number; fun: number }) => e.up + e.fun;
export const split = (e: { up: number; fun: number }) => `${plural(e.up, 'upvote')}, ${e.fun} Fun`;
export const points = (e: { up: number; fun: number }) =>
  `${plural(total(e), 'point')} (${split(e)})`;

/** 1st, 2nd, 3rd, 4th, 11th, 21st */
export function ordinal(n: number) {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${(!teen && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th'}`;
}

/** Did most points come from accounts made after the challenge started? The owner may want to look. */
export const mostlyNew = (e: Pick<Entry, 'up' | 'fun' | 'newPoints'>) =>
  (e.newPoints ?? 0) * 2 > total(e);

/** One line for each tie that decided a place in the top 5. */
export function ties(entries: readonly Entry[]) {
  const placed = entries
    .filter((e) => e.place !== null && !e.out && !e.hidden)
    .sort((a, b) => a.place! - b.place!);
  return placed.slice(0, 5).flatMap((a, i) => {
    const b = placed[i + 1];
    if (!b || total(a) !== total(b)) {
      return [];
    }
    const why = a.up > b.up ? 'has more upvotes' : 'entered first';
    return `${a.build.title} and ${b.build.title} tied on ${plural(total(a), 'point')}. ${a.build.title} ${why}, so it is ${ordinal(a.place!)}.`;
  });
}

/** Who would place if a running challenge ended now. */
export const standing = (entries: readonly Entry[]) =>
  entries.filter((e) => !e.judge && !e.out && !e.hidden && total(e) > 0);
