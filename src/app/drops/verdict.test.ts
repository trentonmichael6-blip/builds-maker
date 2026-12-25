import { DropFacts, judge, likedPerks, sameOrBetterPerks, strongerPiece } from './verdict';

const f = (more: Partial<DropFacts> = {}): DropFacts => ({
  isArmor: true,
  isExotic: false,
  upgrades: [],
  otherCopies: 1,
  ...more,
});

test('wanted items win over everything else', () => {
  expect(judge(f({ wishlist: { build: 'Daybreak' }, beatenBy: 'X' }))).toMatchObject({
    verdict: 'wishlist',
    reason: 'It is the one you want for Daybreak.',
  });
});

test('names the loadout an upgrade is for', () => {
  expect(judge(f({ upgrades: ['Sunline', 'Daybreak'] })).label).toBe(
    'Upgrade for Sunline and 1 more',
  );
});

test('never says delete for something protected, liked or higher power', () => {
  for (const more of [
    { protectedBecause: 'You locked it' },
    { community: 'good' as const },
    { higherPower: true },
  ]) {
    expect(judge(f({ beatenBy: 'X', ...more })).verdict).not.toBe('delete');
  }
});

test('says delete only when something replaces it', () => {
  expect(judge(f({ beatenBy: 'Iron Vest' })).verdict).toBe('delete');
  expect(judge(f()).verdict).toBe('unsure');
  expect(judge(f({ isArmor: false, community: 'bad' })).verdict).toBe('unsure');
  expect(judge(f({ isArmor: false, otherCopies: 0 })).verdict).toBe('unsure');
});

test('explains what it would be compared with', () => {
  expect(judge(f({ nearCopy: 'Iron Vest' })).reason).toContain('Iron Vest');
  expect(judge(f({ totals: { mine: 70, best: 81 } })).reason).toContain('81');
  expect(judge(f({ junk: true, wishlist: {} })).verdict).toBe('delete');
});

test('first exotic and best totals are keepers', () => {
  expect(judge(f({ isExotic: true, otherCopies: 0 })).verdict).toBe('keep');
  expect(judge(f({ bestTotal: true })).verdict).toBe('keep');
});

test('a copy with the same perks or more replaces another', () => {
  const a = [['Rapid Hit'], ['Kill Clip']];
  expect(sameOrBetterPerks([['Rapid Hit', 'Outlaw'], ['Enhanced Kill Clip']], a)).toBe(true);
  expect(sameOrBetterPerks([['Rapid Hit'], ['Rampage']], a)).toBe(false);
  expect(sameOrBetterPerks([['Rapid Hit']], [])).toBe(false);
});

test('counts a perk only when a fair share of the lists want it', () => {
  const votes = new Map([
    ['Rapid Hit', 40],
    ['Kill Clip', 60],
    ['Outlaw', 3],
  ]);
  expect(likedPerks([['Rapid Hit', 'Outlaw'], ['Enhanced Kill Clip']], votes, 100)).toEqual([
    'Rapid Hit',
    'Kill Clip',
  ]);
  expect(likedPerks([['Outlaw'], ['Rampage']], votes, 100)).toEqual([]);
});

test('compares main perks with your other copies', () => {
  const gun = (perks: DropFacts['perks'], more = {}) =>
    judge(f({ isArmor: false, perks, ...more }));
  expect(gun({ liked: ['A', 'B'] }).verdict).toBe('keep');
  expect(gun({ liked: ['A', 'B'], best: ['A', 'B'] }).verdict).toBe('unsure');
  expect(gun({ liked: ['A'], best: ['A', 'B'] }).verdict).toBe('weaker');
  expect(gun({ liked: ['A'], best: ['C'] }).verdict).toBe('unsure');
  expect(gun({ liked: ['A'] }, { otherCopies: 0 }).verdict).toBe('keep');
  // Locked, wanted or in a loadout still comes first
  expect(gun({ liked: [], best: ['A', 'B'] }, { protectedBecause: 'You locked it' }).verdict).toBe(
    'keep',
  );
});

test('a stronger piece needs the same top stat and clearly more', () => {
  const p = (stats: number[], tier = 5) => ({ stats, tier });
  expect(strongerPiece(p([30, 20, 10]), [p([30, 25, 12])])?.by).toBe(7);
  expect(strongerPiece(p([30, 20, 10]), [p([30, 22, 10])])).toBeUndefined();
  expect(strongerPiece(p([30, 20, 10]), [p([25, 30, 20])])).toBeUndefined();
  expect(strongerPiece(p([30, 20, 10]), [p([30, 30, 20], 4)])).toBeUndefined();
});
