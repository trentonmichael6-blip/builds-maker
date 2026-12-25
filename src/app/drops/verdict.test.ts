import { DropFacts, judge, sameOrBetterPerks } from './verdict';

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
