/**
 * Comparing armor pieces: which ones are beaten outright, and which are so
 * close that keeping both is pointless. No game or store code in here so it can
 * be tested on its own.
 */

/** Stats as a list in a fixed order, as if fully masterworked. */
export interface Piece {
  id: string;
  /** Helmet, arms and so on */
  slot: number;
  classType: number;
  /** Armor set, if the piece has a set bonus */
  setHash?: number;
  /** Item hash, only for exotics */
  exotic?: number;
  stats: number[];
  /** Stat the tuning slot can raise. "any" when it isn't locked to one. */
  tuning?: number | 'any';
  /** Has the older +3 artifice slot */
  artifice?: boolean;
  /** Raid or other special mod slot */
  modSlot?: string;
  /** Fixed perks on the piece, like exotic class item perks */
  perks: number[];
  tier: number;
  power: number;
}

export const total = (p: Piece) => p.stats.reduce((a, b) => a + b, 0);

/** Same slot, class, set and exotic, so one could stand in for the other. */
const sameKind = (a: Piece, b: Piece) =>
  a.slot === b.slot &&
  a.classType === b.classType &&
  a.setHash === b.setHash &&
  a.exotic === b.exotic;

/** Can b do everything a can, apart from stats? */
const coversExtras = (b: Piece, a: Piece) =>
  (a.tuning === undefined || a.tuning === b.tuning || b.tuning === 'any') &&
  (!a.artifice || Boolean(b.artifice)) &&
  (!a.modSlot || a.modSlot === b.modSlot) &&
  a.perks.every((p) => b.perks.includes(p)) &&
  b.tier >= a.tier;

/**
 * Is b at least as good as a in every way? "same" means there is nothing
 * between them, so it doesn't matter which one stays.
 */
export function beats(b: Piece, a: Piece): 'better' | 'same' | false {
  if (a.id === b.id || !sameKind(a, b) || !coversExtras(b, a)) {
    return false;
  }
  if (!b.stats.every((s, i) => s >= a.stats[i])) {
    return false;
  }
  return b.stats.some((s, i) => s > a.stats[i]) || !coversExtras(a, b) ? 'better' : 'same';
}

export interface Beaten {
  piece: Piece;
  by: Piece;
  same: boolean;
}

/** Newer items have higher instance IDs. */
const newer = (a: Piece, b: Piece) => a.id.length - b.id.length || (a.id > b.id ? 1 : -1);

/** Positive when a is the one to hold on to. */
function preferred(a: Piece, b: Piece, isProtected: (id: string) => boolean) {
  return (
    Number(isProtected(a.id)) - Number(isProtected(b.id)) ||
    total(a) - total(b) ||
    a.tier - b.tier ||
    a.power - b.power ||
    newer(a, b)
  );
}

/** Every piece that another piece fully replaces. Never points at a piece that is itself beaten. */
export function findBeaten(pieces: Piece[], isProtected: (id: string) => boolean): Beaten[] {
  const replacements = new Map<Piece, { by: Piece; same: boolean }[]>();
  const kinds = Map.groupBy(
    pieces,
    (p) => `${p.slot}|${p.classType}|${p.setHash ?? ''}|${p.exotic ?? ''}`,
  );
  for (const group of kinds.values()) {
    for (const a of group) {
      for (const b of group) {
        const r = beats(b, a);
        if (r === 'better' || (r === 'same' && preferred(b, a, isProtected) > 0)) {
          replacements.set(a, [...(replacements.get(a) ?? []), { by: b, same: r === 'same' }]);
        }
      }
    }
  }
  const out: Beaten[] = [];
  for (const [piece, options] of replacements) {
    if (isProtected(piece.id)) {
      continue;
    }
    const lasting = options
      .filter((o) => !replacements.has(o.by) || isProtected(o.by.id))
      .sort((x, y) => preferred(y.by, x.by, isProtected));
    if (lasting.length) {
      out.push({ piece, ...lasting[0] });
    }
  }
  return out;
}

export interface SimilarGroup {
  keep: Piece;
  why: string;
  others: Piece[];
}

/** Close enough that the difference won't be felt: a few points spread around. */
export function isSimilar(a: Piece, b: Piece) {
  const diffs = a.stats.map((s, i) => Math.abs(s - b.stats[i]));
  return (
    sameKind(a, b) &&
    a.tuning === b.tuning &&
    a.modSlot === b.modSlot &&
    Boolean(a.artifice) === Boolean(b.artifice) &&
    a.perks.length === b.perks.length &&
    a.perks.every((p) => b.perks.includes(p)) &&
    Math.max(...diffs) <= 4 &&
    diffs.reduce((x, y) => x + y, 0) <= 10
  );
}

/** Group near copies around the best one. Only groups with something to clean up are returned. */
export function findSimilar(pieces: Piece[], isProtected: (id: string) => boolean): SimilarGroup[] {
  const left = pieces.toSorted((a, b) => preferred(b, a, isProtected));
  const groups: SimilarGroup[] = [];
  while (left.length) {
    const keep = left.shift()!;
    const others = left.filter((p) => !isProtected(p.id) && isSimilar(keep, p));
    for (const o of others) {
      left.splice(left.indexOf(o), 1);
    }
    if (others.length) {
      const next = others[0];
      groups.push({
        keep,
        others,
        why: isProtected(keep.id)
          ? 'It is locked, tagged or in a loadout'
          : total(keep) > total(next)
            ? 'It has the highest total'
            : keep.tier > next.tier
              ? 'Same total, but a higher tier'
              : keep.power > next.power
                ? 'Same total, but higher power'
                : 'Same total, and it is the newest',
      });
    }
  }
  return groups;
}
