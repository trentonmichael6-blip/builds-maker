import { Build } from 'app/community/types';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import { Loadout } from './loadout-types';
import { groupWishlists, isMade, modesInNotes, modesOf, withModes } from './modes';

const make = (name: string, notes?: string, hashes: number[] = []) =>
  ({
    id: name,
    name,
    notes,
    classType: DestinyClass.Hunter,
    items: hashes.map((hash) => ({ id: '0', hash, amount: 1, equip: true })),
  }) as Loadout;
const post = (mode: Build['mode'], hashes: number[], classType = DestinyClass.Hunter) =>
  ({
    mode,
    classType,
    loadout: { equipped: hashes.map((hash) => ({ hash })), mods: [] },
  }) as unknown as Build;

test('reads the mode from the notes and nothing that only looks like it', () => {
  expect(modesInNotes('DB-P #PvP Dodge')).toEqual(['PvP']);
  expect(modesInNotes('#pve,#PVP')).toEqual(['PvP', 'PvE']);
  expect(modesInNotes('good in PvP, #PvPvE #pvp-ish x#PvE')).toEqual([]);
  expect(modesInNotes(undefined)).toEqual([]);
});

test('changes only the mode tags', () => {
  const notes = 'DB-P #PvP Dodge.\n\nHeal  twice, #Hunter';
  expect(withModes(notes, ['PvP'])).toBe(notes);
  expect(withModes(notes, ['PvP', 'PvE'])).toBe(`${notes} #PvE`);
  expect(withModes(notes, ['PvE'])).toBe('DB-P Dodge.\n\nHeal  twice, #Hunter #PvE');
  expect(withModes(notes, [])).toBe('DB-P Dodge.\n\nHeal  twice, #Hunter');
  expect(withModes(undefined, ['PvE'])).toBe('#PvE');
  expect(withModes('#PvP #PvE #PvP', ['PvP'])).toBe('#PvP #PvP');
  expect(withModes('a #PvP #PvP b', ['PvE'])).toBe('a b #PvE');
  expect(withModes('a'.repeat(2045), ['PvP'])).toBeUndefined();
});

test('uses a posted build with the same gear when there is no tag', () => {
  const gear = [1, 2, 3, 4];
  expect(modesOf(make('a', '', gear), [post('Raid', gear)])).toEqual(['PvE']);
  expect(modesOf(make('a', '#PvP', gear), [post('Raid', gear)])).toEqual(['PvP']);
  expect(modesOf(make('a', '', gear), [post('Any', gear)])).toEqual(['PvP', 'PvE']);
  // Not a guess: other gear, another class, or a mode that is a bit of both
  expect(modesOf(make('a', '', gear), [post('PvP', [1, 2, 9])])).toEqual([]);
  expect(modesOf(make('a', '', gear), [post('PvP', gear, DestinyClass.Titan)])).toEqual([]);
  expect(modesOf(make('a', '', gear), [post('Gambit', gear), post('PvP', [])])).toEqual([]);
});

test('puts a Wishlist version under the newest version of its build', () => {
  const groups = (names: string[]) =>
    groupWishlists(names.map((n) => make(n))).map((g) => [
      g.main.name,
      ...g.wishlists.map((w) => w.name),
    ]);
  expect(
    groups([
      'Daybreak Wishlist',
      'Daybreak 3.9',
      'Sunline 1.0',
      'Daybreak 3.10',
      'Daybreak 3.2 Radar',
    ]),
  ).toEqual([
    ['Daybreak 3.9'],
    ['Sunline 1.0'],
    ['Daybreak 3.10', 'Daybreak Wishlist'],
    ['Daybreak 3.2 Radar'],
  ]);
  expect(groups(['Matchbook (Wishlist) 1.1', 'Matchbook v1.0'])).toEqual([
    ['Matchbook v1.0', 'Matchbook (Wishlist) 1.1'],
  ]);
  // Alone in this half, so it stands on its own
  expect(groups(['Alone Wishlist', 'Wishlist'])).toEqual([['Alone Wishlist'], ['Wishlist']]);
});

test('knows which ones were made for someone', () => {
  expect(isMade(make('a', 'P-011 #PvE #Made_for_me Loop'))).toBe(true);
  expect(isMade(make('a', '#Made_for_me_too'))).toBe(false);
});
