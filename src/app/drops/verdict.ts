/**
 * What to do with a new drop. Everything here is plain data so the order of the
 * rules can be tested. When nothing clearly applies the answer is "can't tell".
 */
export type Verdict = 'wishlist' | 'upgrade' | 'keep' | 'delete' | 'unsure';

export const verdictNames: Record<Verdict, string> = {
  wishlist: 'Matches your wishlist',
  upgrade: 'Upgrade',
  keep: 'Keep',
  delete: 'Looks safe to delete',
  unsure: "Can't tell",
};

export interface DropFacts {
  isArmor: boolean;
  isExotic: boolean;
  /** On the wishlist, and this copy has the roll. The build it is for, if any. */
  wishlist?: { build?: string };
  /** On the wishlist, but this copy has a different roll */
  wishlistOtherRoll?: boolean;
  /** Builds or loadouts this would improve */
  upgrades: string[];
  /** Already equipped, locked, tagged or in a loadout, and why */
  protectedBecause?: string;
  /** Name of a piece that fully replaces this one */
  beatenBy?: string;
  /** This has more power than the piece that replaces it */
  higherPower?: boolean;
  /** Other copies of this item, or of the same set and slot for armor */
  otherCopies: number;
  /** Community god roll list says yes or no */
  community?: 'good' | 'bad';
  /** Already tagged as junk */
  junk?: boolean;
  /** Name of a piece within a few points of this one */
  nearCopy?: string;
  /** Total stats of this piece, and of the best other one from its set and slot */
  totals?: { mine: number; best: number };
  /** Highest total stats of its set and slot */
  bestTotal?: boolean;
}

export function judge(f: DropFacts): { verdict: Verdict; label: string; reason: string } {
  const say = (verdict: Verdict, reason: string, label = verdictNames[verdict]) => ({
    verdict,
    label,
    reason,
  });
  if (f.junk) {
    return say('delete', 'You tagged it as junk.');
  }
  if (f.wishlist) {
    return say(
      'wishlist',
      f.wishlist.build
        ? `It is the one you want for ${f.wishlist.build}.`
        : 'You put this on your wishlist.',
    );
  }
  if (f.upgrades.length) {
    const more = f.upgrades.length > 1 ? ` and ${f.upgrades.length - 1} more` : '';
    return say(
      'upgrade',
      f.isArmor
        ? 'It is better than the piece in there now, and no stat goes down.'
        : 'It has the roll that build is looking for.',
      `Upgrade for ${f.upgrades[0]}${more}`,
    );
  }
  if (f.protectedBecause) {
    return say('keep', `${f.protectedBecause}.`);
  }
  if (f.community === 'good') {
    return say('keep', 'The community god roll list likes this roll.');
  }
  if (f.beatenBy) {
    return f.higherPower
      ? say('unsure', `Your ${f.beatenBy} replaces it, but this has higher power. Infuse it first.`)
      : say(
          'delete',
          f.isArmor
            ? `Your ${f.beatenBy} is as good or better in every stat.`
            : 'You own another copy with all the same perks.',
        );
  }
  if (f.isExotic && f.otherCopies === 0) {
    return say('keep', 'It is your only copy of this exotic.');
  }
  if (f.isArmor && f.bestTotal && f.otherCopies > 0) {
    return say('keep', 'It has the highest total of any you own from this set and slot.');
  }
  if (f.wishlistOtherRoll) {
    return say('unsure', 'You want this item, but with a different roll.');
  }
  if (f.community === 'bad') {
    return say('unsure', 'The community list calls this a bad roll. Nothing you own replaces it.');
  }
  if (f.otherCopies === 0) {
    return say('unsure', 'It is the only one you own, so try it first.');
  }
  if (f.nearCopy) {
    return say('unsure', `It is almost the same as your ${f.nearCopy}. You likely only need one.`);
  }
  if (f.totals) {
    return say(
      'unsure',
      `Its stats add up to ${f.totals.mine}. Your best from this set and slot has ${f.totals.best}.`,
    );
  }
  return say(
    'unsure',
    `You own ${f.otherCopies} more with different perks. Compare them before you pick one.`,
  );
}

/** Can copy b do everything copy a can? Each list holds the perk names in one column. */
export function sameOrBetterPerks(b: string[][], a: string[][]) {
  const clean = (n: string) => n.replace(/^Enhanced /, '').toLowerCase();
  const has = new Set(b.flat().map(clean));
  return a.length > 0 && a.flat().every((n) => has.has(clean(n)));
}
