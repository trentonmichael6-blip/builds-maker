import { PublicDefs } from 'app/sign-in/lite-defs';
import { BucketHashes } from 'data/d2/generated-enums';
import { Change, Saved, changesBetween, parts, readSaved } from './changes';

const items: Record<number, [string, number?, string?, string?]> = {
  1: ['Bygones', BucketHashes.KineticWeapons],
  2: ['Vigil', BucketHashes.KineticWeapons],
  3: ['Bygones', BucketHashes.KineticWeapons],
  4: ['Thunderlord', BucketHashes.PowerWeapons],
  10: ['Fine Hat', BucketHashes.Helmet],
  11: ['Fine Vest', BucketHashes.ChestArmor],
  20: ['Gunslinger', BucketHashes.Subclass],
  21: ['Nightstalker', BucketHashes.Subclass],
  30: ['Golden Gun', 0, 'hunter.solar.supers'],
  31: ['Blade Barrage', 0, 'hunter.solar.supers'],
  32: ['Knock Em Down', 0, 'hunter.solar.aspects'],
  33: ['Ember of Torches', 0, 'hunter.solar.fragments'],
  34: ['Ember of Ashes', 0, 'hunter.solar.fragments'],
  35: ['Empty Fragment Socket', 0, 'hunter.solar.fragments'],
  40: ['Kill Clip', 0, 'frames', 'Trait'],
  41: ['Rampage', 0, 'frames', 'Trait'],
  42: ['Kill Clip', 0, 'frames', 'Enhanced Trait'],
  50: ['Kinetic Loader', 0, 'mods'],
  51: ['Recuperation', 0, 'mods'],
};
const table = (get: (h: number) => unknown) => ({ get, getOptional: get });
const defs = {
  InventoryItem: table((h) => {
    const i = items[h];
    return (
      i && {
        displayProperties: { name: i[0], icon: '' },
        inventory: { bucketTypeHash: i[1] ?? 0 },
        itemTypeDisplayName: i[3] ?? '',
        plug: { plugCategoryIdentifier: i[2] ?? '' },
      }
    );
  }),
  Stat: table((h) => ({ displayProperties: { name: h === 7 ? 'Weapons' : 'Super' } })),
} as unknown as PublicDefs;

const saved = (hashes: number[], o: Partial<Saved> = {}, mods: number[] = []): Saved => ({
  title: 'Daybreak',
  mode: 'PvP',
  classType: 1,
  loadout: { equipped: hashes.map((hash) => ({ hash })), mods },
  details: {},
  ...o,
});
const say = (c: Change) => {
  const words = parts(c).map((p) => (typeof p === 'string' ? p : `[${p.name}]`));
  return words.join(' ');
};
const lines = (a: Saved, b: Saved) => changesBetween(defs, a, b).main.map(say);

test('nothing changed', () => {
  const b = saved([1, 4, 20], { details: { 1: { perks: [40] } } }, [50, 50]);
  expect(changesBetween(defs, b, JSON.parse(JSON.stringify(b)) as Saved)).toEqual({
    main: [],
    wishlist: [],
  });
});

test('items swapped, added and removed', () => {
  expect(lines(saved([1, 4]), saved([2, 10]))).toEqual([
    'Kinetic: [Bygones] to [Vigil]',
    'Power: removed [Thunderlord]',
    'Helmet: added [Fine Hat]',
  ]);
  expect(lines(saved([1]), saved([3]))).toEqual(['Kinetic: [another Bygones]']);
});

test('rolls, but not a roll nobody saved', () => {
  const roll = (perks: number[]) => saved([1], { details: { 1: { perks } } });
  expect(lines(roll([40, 33]), roll([33, 41]))).toEqual(['Bygones roll: [Kill Clip] to [Rampage]']);
  expect(lines(roll([40]), roll([42]))).toEqual([
    'Bygones roll: [Kill Clip] to [Enhanced Kill Clip]',
  ]);
  expect(lines(saved([1]), roll([40]))).toEqual([]);
});

test('mods with copies', () => {
  expect(lines(saved([1], {}, [50, 50, 50]), saved([1], {}, [50, 51, 51]))).toEqual([
    'Mods: added [Recuperation x2] removed [Kinetic Loader x2]',
  ]);
});

test('subclass pieces', () => {
  const sub = (hash: number, plugs: number[]) =>
    saved([], { loadout: { equipped: [{ hash, socketOverrides: { ...plugs } }], mods: [] } });
  expect(lines(sub(20, [30, 32, 33, 35]), sub(20, [31, 32, 33, 34]))).toEqual([
    'Super: [Golden Gun] to [Blade Barrage]',
    'Fragments: added [Ember of Ashes]',
  ]);
  expect(lines(sub(20, [30, 32, 33]), sub(21, [31, 34]))).toEqual([
    'Subclass: [Gunslinger] to [Nightstalker]',
    'Super: [Golden Gun] to [Blade Barrage]',
  ]);
});

test('armor stats are added up, only when every piece has them', () => {
  const armor = (hat: object, vest: object) =>
    saved([10, 11], { details: { 10: { stats: { ...hat } }, 11: { stats: { ...vest } } } });
  expect(lines(armor({ 7: 30 }, { 7: 10, 8: 20 }), armor({ 7: 30 }, { 7: 25, 8: 15 }))).toEqual([
    'Armor stats: [Weapons +15] [Super -5]',
  ]);
  expect(lines(armor({ 7: 30 }, {}), armor({ 7: 10 }, { 7: 30 }))).toEqual([]);
});

test('name, activity and class', () => {
  expect(lines(saved([]), saved([], { title: 'Dusk', mode: 'PvE', classType: 0 }))).toEqual([
    'Name: [Daybreak] to [Dusk]',
    'Activity: [PvP] to [PvE]',
    'Class: [Hunter] to [Titan]',
  ]);
});

test('the Wishlist version on its own', () => {
  const wish = (hash: number) => saved([1], { wishlist: { equipped: [{ hash }], mods: [] } });
  const only = (a: Saved, b: Saved) => {
    const c = changesBetween(defs, a, b);
    expect(c.main).toEqual([]);
    return c.wishlist.map(say);
  };
  expect(only(wish(1), wish(2))).toEqual(['Kinetic: [Bygones] to [Vigil]']);
  expect(only(saved([1]), wish(2))).toEqual(['Wishlist version: [added]']);
  expect(only(wish(2), saved([1]))).toEqual(['Wishlist version: [removed]']);
});

test('items the site does not know are left out', () => {
  expect(lines(saved([999], {}, [998]), saved([1], {}, [997]))).toEqual([
    'Kinetic: added [Bygones]',
  ]);
});

test('reads a saved copy, and nothing else', () => {
  expect(readSaved(JSON.stringify(saved([1])))?.title).toBe('Daybreak');
  for (const bad of [undefined, '', '{', 'null', '5', '{}', '{"loadout":{"equipped":4}}']) {
    expect(readSaved(bad)).toBeUndefined();
  }
});
