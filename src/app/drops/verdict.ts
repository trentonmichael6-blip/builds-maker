/**
 * What to do with a new drop. Everything here is plain data so the order of the
 * rules can be tested. When nothing clearly applies the answer is "can't tell".
 */
export type Verdict = 'wishlist' | 'upgrade' | 'keep' | 'weaker' | 'delete' | 'unsure';

export const verdictNames: Record<Verdict, string> = {
  wishlist: 'Matches your wishlist',
  upgrade: 'Upgrade',
  keep: 'Keep',
  weaker: 'You own a better one',
  delete: 'Looks safe to delete',
  unsure: "Can't tell",
};

export interface PerkCheck {
  /** Main perks on this copy that the lists recommend, one per column */
  liked: string[];
  /** The same for your best other copy */
  best?: string[];
}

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
  /** How the two main perks do on the community lists, next to your best other copy */
  perks?: PerkCheck;
  /** Names of the two main perks, to help compare */
  mainPerks?: string[];
  /** Another piece with the same top stat and clearly more stats overall */
  strongerPiece?: { name: string; by: number };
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
  if (f.perks) {
    const { liked, best } = f.perks;
    const names = liked.join(' and ');
    if (liked.length >= 2 && best?.join() === liked.join()) {
      return say(
        'unsure',
        `You already have one with ${names}. Keep whichever has the better barrel and magazine.`,
      );
    }
    if (liked.length >= 2) {
      return say(
        'keep',
        `${names} are both picks on the community lists for this gun.${
          best?.length === 2 ? ` You also have one with ${best.join(' and ')}.` : ''
        }`,
      );
    }
    if (best && best.length > liked.length) {
      return say(
        'weaker',
        `You have one with ${best.join(' and ')}, which the community lists like more. ${
          liked.length ? `This one only has ${names}.` : 'Neither main perk here is on them.'
        }`,
      );
    }
    if (f.otherCopies === 0 && liked.length) {
      return say('keep', `${names} is a community pick, and it is your only one.`);
    }
  }
  if (f.strongerPiece) {
    return say(
      'weaker',
      `Your ${f.strongerPiece.name} has the same top stat and ${f.strongerPiece.by} more in total. This one could still suit a different mix.`,
    );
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
  const has = f.mainPerks?.length ? `This has ${f.mainPerks.join(' and ')}. ` : '';
  if (f.perks?.liked.length) {
    return say(
      'unsure',
      `${has}Only ${f.perks.liked.join(' and ')} is a community pick, and none of your ${f.otherCopies} others do better.`,
    );
  }
  return say(
    'unsure',
    f.perks
      ? `${has}Neither is a community pick, but none of your ${f.otherCopies} others have one either.`
      : `${has}The community lists don't cover this gun. You own ${f.otherCopies} more.`,
  );
}

/** Can copy b do everything copy a can? Each list holds the perk names in one column. */
export function sameOrBetterPerks(b: string[][], a: string[][]) {
  const clean = (n: string) => n.replace(/^Enhanced /, '').toLowerCase();
  const has = new Set(b.flat().map(clean));
  return a.length > 0 && a.flat().every((n) => has.has(clean(n)));
}

const plain = (n: string) => n.replace(/^Enhanced /, '');

/**
 * Which main perks do the lists recommend here? Takes the best option in each column.
 * A perk only counts when a fair share of the rolls ask for it, since long lists
 * mention nearly everything once.
 */
export function likedPerks(columns: string[][], votes: Map<string, number>, rolls: number) {
  return columns.flatMap((column) => {
    const best = column
      .map(plain)
      .filter((p) => (votes.get(p) ?? 0) >= Math.max(2, rolls * 0.15))
      .sort((a, b) => (votes.get(b) ?? 0) - (votes.get(a) ?? 0))[0];
    return best ? [best] : [];
  });
}

/** Armor with the same top stat and at least this much more overall is simply stronger. */
const CLEARLY_MORE = 6;
export function strongerPiece<T extends { stats: number[]; tier: number }>(mine: T, others: T[]) {
  const sum = (p: T) => p.stats.reduce((a, b) => a + b, 0);
  const top = (p: T) => p.stats.indexOf(Math.max(...p.stats));
  const best = others
    .filter(
      (o) =>
        o.tier >= mine.tier &&
        top(o) === top(mine) &&
        Math.max(...o.stats) >= Math.max(...mine.stats) &&
        sum(o) - sum(mine) >= CLEARLY_MORE,
    )
    .sort((a, b) => sum(b) - sum(a))[0];
  return best && { piece: best, by: sum(best) - sum(mine) };
}
