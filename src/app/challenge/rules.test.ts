import { Challenge } from './client';
import { Choice, WEEK, countdown, fairTwists, hasItems, openWeeks, twists } from './rules';

test('countdown', () => {
  expect(countdown(0)).toBe('1m');
  expect(countdown(-5)).toBe('1m');
  expect(countdown(60_000)).toBe('1m');
  expect(countdown(59 * 60_000 + 1)).toBe('1h 0m');
  expect(countdown(7 * 86_400_000)).toBe('7d 0h');
  expect(countdown(86_400_000 - 1)).toBe('1d 0h');
});

test('a twist never rules out the item itself', () => {
  const gun = (o: Partial<Choice>, slot: string, element: string): Choice => ({
    hash: 1,
    name: 'x',
    exotic: false,
    gun: { slot, element },
    ...o,
  });
  expect(fairTwists({ hash: 1, name: 'x', exotic: true })).not.toContain('noExoticArmor');
  expect(fairTwists({ hash: 1, name: 'x', exotic: true })).toContain('only:arc');
  expect(fairTwists(gun({ exotic: true }, 'kinetic', 'kinetic'))).not.toContain('noExoticGun');
  expect(fairTwists(gun({}, 'kinetic', 'kinetic'))).toHaveLength(twists.length);
  expect(fairTwists(gun({}, 'energy', 'solar'))).toEqual([
    'noExoticArmor',
    'noExoticGun',
    'only:solar',
  ]);
});

test('any version of the item counts', () => {
  const c = { items: [{ name: 'A', hashes: [1, 2] }] };
  expect(hasItems(c, { equipped: [{ hash: 2 }], mods: [] })).toBe(true);
  expect(hasItems(c, { equipped: [{ hash: 3 }], mods: [] })).toBe(false);
});

test('open weeks leave out the running and planned ones', () => {
  const now = Date.UTC(2026, 11, 26);
  const week = Date.UTC(2026, 11, 22, 17);
  const c = (id: string, n: number) => ({ id, starts: week + n * WEEK }) as Challenge;
  const current = { ...c('a', 0), entries: [] };
  expect(openWeeks({ now, current: null }).slice(0, 2)).toEqual([week, week + WEEK]);
  const planned = [c('b', 1), c('d', 3)];
  expect(openWeeks({ now, current, planned }).slice(0, 2)).toEqual([
    week + 2 * WEEK,
    week + 4 * WEEK,
  ]);
  expect(openWeeks({ now, current, planned }, 'b')[0]).toBe(week + WEEK);
});
