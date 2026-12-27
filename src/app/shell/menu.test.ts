import { families, mainPages, placeOf, tabsFor } from './menu';

const nothing = { challenge: false, tested: false, ideas: false, setups: false };
const names = (...args: Parameters<typeof tabsFor>) => tabsFor(...args).map((p) => p.text);

test('empty pages stay out of the tabs until they have something', () => {
  expect(names('/wheel', undefined, true)).toEqual([]);
  expect(names('/wheel', nothing, true)).toEqual([]);
  expect(names('/wheel', { ...nothing, challenge: true }, false)).toEqual([
    'Exotic Wheel',
    'Weekly Challenge',
  ]);
});

test('someone on an empty page can get back from it', () => {
  expect(names('/ideas', nothing, false)).toEqual(['Exotic Wheel', 'Build Ideas']);
});

test('signed out, only pages that work without an account', () => {
  expect(names('/builds', nothing, false)).toEqual(['Builds', 'Scroll Builds']);
  expect(names('/builds', nothing, true)).toEqual(['Builds', 'Scroll Builds', 'Build Finder']);
});

test('a page is in one family, and one build is not a list', () => {
  const all = families.flat().map((p) => p.to);
  expect(new Set(all).size).toBe(all.length);
  expect(names('/builds/abc', nothing, true)).toEqual([]);
  expect(mainPages).toHaveLength(5);
});

test('addresses with and without an account', () => {
  expect(placeOf('/123/d2/builds/')).toBe('/builds');
  expect(placeOf('/builds')).toBe('/builds');
  expect(placeOf('/')).toBe('/');
});
