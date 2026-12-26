import { twists } from 'app/challenge/rules';
import { WheelRule } from './client';
import {
  Exotic,
  everything,
  fairRules,
  planRule,
  poolOf,
  readSaved,
  ruleFits,
  wordsLeft,
} from './pool';

const base = { icon: '/i.jpg', type: 'Hand Cannon', slot: 'kinetic', element: 'Kinetic' };
const gun = (o: Partial<Exotic> = {}): Exotic => ({
  ...base,
  name: 'A',
  hashes: [1],
  kind: 'weapon',
  ...o,
});
const armor = (o: Partial<Exotic> = {}): Exotic => ({
  icon: '/i.jpg',
  name: 'B',
  hashes: [2, 3],
  kind: 'armor',
  cls: 1,
  type: 'Helmet',
  slot: 'helmet',
  ...o,
});
const names = (l: Exotic[]) => l.map((x) => x.name).join('');
const none = new Set<number>();

test('filters', () => {
  const list = [
    gun(),
    armor(),
    armor({ name: 'C', cls: 0, hashes: [4] }),
    gun({ name: 'D', hashes: [5] }),
  ];
  const pool = (f: object, owned = none, used = none) =>
    names(poolOf(list, { ...everything, ...f }, owned, used));
  expect(pool({})).toBe('ABCD');
  expect(pool({ cls: '1' })).toBe('ABD');
  expect(pool({ cls: '0' })).toBe('ACD');
  expect(pool({ cls: '2', kind: 'armor' })).toBe('');
  expect(pool({ kind: 'weapon' })).toBe('AD');
  // Any version counts, owned or used
  expect(pool({ owned: true }, new Set([3, 5]))).toBe('BD');
  expect(pool({ owned: true })).toBe('');
  expect(pool({ fresh: true }, none, new Set([3, 1]))).toBe('CD');
  expect(pool({}, none, new Set([3, 1]))).toBe('ABCD');
});

test('a rule the site checks never rules out the exotic', () => {
  const fits = (x: Exotic) =>
    twists.filter((t) => ruleFits(x, { text: t.name, twist: t.key })).map((t) => t.key);
  expect(fits(gun())).toEqual([
    'noExoticArmor',
    'only:arc',
    'only:solar',
    'only:void',
    'only:stasis',
    'only:strand',
  ]);
  expect(fits(gun({ slot: 'energy', element: 'Void' }))).toEqual(['noExoticArmor', 'only:void']);
  // A Kinetic gun in the Energy slot fails every element
  expect(fits(gun({ slot: 'energy', element: 'Kinetic' }))).toEqual(['noExoticArmor']);
  expect(fits(armor())).toHaveLength(6);
  expect(fits(armor())).not.toContain('noExoticArmor');
  // Armor built around one element keeps it
  expect(fits(armor({ needs: ['super', 'solar'] }))).toEqual(['noExoticGun', 'only:solar']);
});

test('a rule in words never takes away what the exotic is for', () => {
  const fits = (x: Exotic, text: string) => ruleFits(x, { text });
  const nighthawk = armor({ needs: ['super', 'solar'] });
  expect(fits(nighthawk, 'No super')).toBe(false);
  expect(fits(nighthawk, 'Never use your Super')).toBe(false);
  expect(fits(nighthawk, 'No grenades')).toBe(true);
  expect(fits(armor({ needs: ['grenade'] }), 'No grenades')).toBe(false);
  expect(fits(armor({ needs: ['grenade'] }), 'No grenade launchers')).toBe(true);
  expect(fits(armor({ needs: ['class'] }), 'No class ability')).toBe(false);
  expect(fits(armor({ needs: ['jump'] }), 'No jumping')).toBe(false);
  expect(fits(gun({ needs: ['aim'] }), 'Never aim down sights')).toBe(false);
  expect(fits(gun(), 'No exotics')).toBe(false);
  expect(fits(armor(), 'No exotic guns')).toBe(true);
  expect(fits(armor(), 'No exotic armor')).toBe(false);
  expect(fits(gun(), 'No hand cannons')).toBe(false);
  expect(fits(gun(), 'No shotguns')).toBe(true);
  expect(fits(gun({ type: 'Combat Bow' }), 'No bows')).toBe(false);
  expect(fits(gun(), 'Only sidearms')).toBe(false);
  expect(fits(gun(), 'Hand cannons only')).toBe(true);
  expect(fits(gun({ slot: 'power' }), 'No power weapons')).toBe(false);
  expect(fits(gun({ ammo: 'heavy' }), 'No heavy')).toBe(false);
  expect(fits(gun({ ammo: 'primary' }), 'No heavy')).toBe(true);
  expect(fits(gun({ ammo: 'special' }), 'Primary weapons only')).toBe(false);
  expect(fits(gun({ ammo: 'primary' }), 'Only primary ammo')).toBe(true);
  expect(fits(gun(), 'Also bring a sidearm')).toBe(true);
});

test('no fair rule leaves nothing to land on', () => {
  const rules: WheelRule[] = [{ text: 'No exotic guns', twist: 'noExoticGun' }];
  expect(fairRules(gun(), rules)).toEqual([]);
  expect(fairRules(gun(), [])).toEqual([]);
  expect(fairRules(armor(), rules)).toEqual(rules);
});

test('a rule goes into the challenge where it belongs, and always fits', () => {
  expect(planRule(undefined, ' hi ')).toEqual({ twists: [], rules: 'hi' });
  expect(planRule({ text: 'Only Arc', twist: 'only:arc' }, '')).toEqual({
    twists: ['only:arc'],
    rules: '',
  });
  const trust = { text: 'x'.repeat(80) };
  const plan = planRule(trust, 'y'.repeat(wordsLeft(trust)));
  expect(plan.twists).toEqual([]);
  expect(plan.rules).toContain('on trust');
  expect(plan.rules).toHaveLength(600);
});

test('whatever is saved in the browser, the page gets something it can use', () => {
  const clean = { filters: everything, rules: false, spins: [] };
  for (const bad of [null, undefined, 5, 'x', [], {}, { filters: 3, spins: 'x', rules: 'yes' }]) {
    expect(readSaved(bad)).toEqual(clean);
  }
  const good = { name: 'Gun', hash: 1 };
  expect(
    readSaved({
      filters: { cls: '1', kind: 'shoe', owned: true },
      rules: true,
      spins: [null, good, { name: {}, hash: 1 }, { ...good, rule: 5 }],
    }),
  ).toEqual({ filters: { ...everything, cls: '1', owned: true }, rules: true, spins: [good] });
});
