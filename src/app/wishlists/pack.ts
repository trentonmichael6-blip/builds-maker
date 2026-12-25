import { DimWishList, WishListRoll } from './types';

/**
 * The full community list is hundreds of thousands of rolls. Saved as plain objects it is
 * larger than browsers allow, so it was downloaded again on every visit. This keeps the
 * same data as one list of numbers plus each piece of text once.
 */
export interface PackedRolls {
  numbers: Uint32Array;
  texts: string[];
}

// Each roll: item, flags, notes, title, description, source list, perk count, perks...
const HEAD = 7;
const EXPERT = 1;
const BAD = 2;

export function packRolls(rolls: readonly WishListRoll[]): PackedRolls {
  const texts: string[] = [''];
  const index = new Map([['', 0]]);
  // 0 means there is no text
  const text = (s: string | undefined) => {
    if (!s) {
      return 0;
    }
    let i = index.get(s);
    if (i === undefined) {
      i = texts.length;
      texts.push(s);
      index.set(s, i);
    }
    return i;
  };
  const numbers = new Uint32Array(rolls.reduce((n, r) => n + HEAD + r.recommendedPerks.size, 0));
  let at = 0;
  for (const r of rolls) {
    numbers[at++] = r.itemHash === (DimWishList.WildcardItemId as number) ? 0 : r.itemHash;
    numbers[at++] = (r.isExpertMode ? EXPERT : 0) | (r.isUndesirable ? BAD : 0);
    numbers[at++] = text(r.notes);
    numbers[at++] = text(r.title);
    numbers[at++] = text(r.description);
    numbers[at++] = r.sourceWishListIndex === undefined ? 0 : r.sourceWishListIndex + 1;
    numbers[at++] = r.recommendedPerks.size;
    for (const p of r.recommendedPerks) {
      numbers[at++] = p;
    }
  }
  return { numbers, texts };
}

export function unpackRolls({ numbers, texts }: PackedRolls): WishListRoll[] {
  const rolls: WishListRoll[] = [];
  for (let at = 0; at < numbers.length;) {
    const [item, flags, notes, title, description, source, count] = numbers.subarray(at, at + HEAD);
    at += HEAD;
    rolls.push({
      itemHash: item || DimWishList.WildcardItemId,
      recommendedPerks: new Set(numbers.subarray(at, at + count)),
      isExpertMode: Boolean(flags & EXPERT),
      isUndesirable: Boolean(flags & BAD),
      notes: texts[notes] || undefined,
      title: texts[title] || undefined,
      description: texts[description] || undefined,
      sourceWishListIndex: source ? source - 1 : undefined,
    });
    at += count;
  }
  return rolls;
}
