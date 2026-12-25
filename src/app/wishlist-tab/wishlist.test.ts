import { DimItem } from 'app/inventory/item-types';
import { plan } from './sources';
import { matchesRoll, mergeWishlist, ownState } from './wishlist';

const names: Record<number, string> = { 1: 'Rapid Hit', 2: 'Enhanced Kill Clip', 3: 'Kill Clip' };
const perk = (h: number) => names[h];
const gun = (hash: number, perks: number[]) =>
  ({
    hash,
    sockets: {
      allSockets: [
        { plugOptions: perks.map((h) => ({ plugDef: { displayProperties: { name: names[h] } } })) },
      ],
    },
  }) as unknown as DimItem;
const armor = { hash: 9, stats: [{ statHash: 5, base: 30 }] } as unknown as DimItem;

test('matches perks, counting enhanced as the same perk', () => {
  expect(matchesRoll(gun(7, [1, 2]), { perks: [1, 3] }, perk)).toBe(true);
  expect(matchesRoll(gun(7, [1]), { perks: [1, 3] }, perk)).toBe(false);
});

test('matches armor by at least the wanted stats', () => {
  expect(matchesRoll(armor, { stats: { 5: 25 } }, perk)).toBe(true);
  expect(matchesRoll(armor, { stats: { 5: 31 } }, perk)).toBe(false);
  expect(matchesRoll(armor, { stats: { 6: 1 } }, perk)).toBe(false);
});

test('tells owning a different roll apart from not owning it', () => {
  expect(ownState(7, { perks: [3] }, [gun(7, [1])], perk)).toBe('other-roll');
  expect(ownState(8, {}, [gun(7, [1])], perk)).toBe('none');
  expect(ownState(7, {}, [gun(7, [1])], perk)).toBe('have');
});

test('adding an item twice updates it', () => {
  const list = mergeWishlist([{ hash: 1, added: 5 }], [{ hash: 1, added: 9, perks: [1] }]);
  expect(list).toEqual([{ hash: 1, added: 5, perks: [1] }]);
});

test.each([
  ['Source: Exotic engrams; extremely rare world drops.', true, 'Focus it at Master Rahool'],
  ['Source: Exotic engrams; extremely rare world drops.', false, 'Open Exotic Engrams'],
  ['Source: Glory Matches in Crucible', true, 'Play Competitive Crucible'],
  ['Source: "Vault of Glass" Raid', false, 'Play the Vault of Glass raid'],
  ['Source: Dungeon "Duality"', false, 'Play the Duality dungeon'],
  ['Source: Exploring Kepler', false, 'Explore Kepler'],
  ['Source: Xûr', false, 'Buy it from Xûr'],
  ['Source: Grandmaster Nightfall', false, 'Play Grandmaster Nightfalls'],
  ['Source: "The Lie" Quest', false, 'Finish the quest "The Lie"'],
])('%s', (source, isArmor, title) => {
  expect(plan(source, isArmor, isArmor)?.title).toBe(title);
});
