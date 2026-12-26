import { nextSlug, readTarget, shortName, slugRule } from './links';

const site = 'https://site.test/builds-maker/';
test.each([
  ['builds/ab12', 'builds/ab12'],
  ['/challenge/', 'challenge'],
  [`${site}builds/ab12?x=1#top`, 'builds/ab12'],
  [`${site}4611686018000000001/d2/challenge/ab12`, 'challenge/ab12'],
  [' wheel ', 'wheel'],
  ['guns/ace-of-spades-1', 'guns/ace-of-spades-1'],
  ['https://example.com/builds/ab12', undefined],
  ['//example.com', undefined],
  ['builds/../settings', undefined],
  ['javascript:alert(1)', undefined],
  ['settings', undefined],
  ['', undefined],
])('reads the page in %s', (typed, target) => {
  expect(readTarget(typed, site)).toBe(target);
});

test('suggests the next episode', () => {
  expect(nextSlug([])).toBe('ep1');
  expect(nextSlug(['ep9', 'ep11', 'short40', 'ep2'])).toBe('ep12');
  expect(slugRule.test(nextSlug(['ep99']))).toBe(true);
});

test('leaves the number off a name', () => {
  expect(shortName('Some Name#1234')).toBe('Some Name');
  expect(shortName('Name')).toBe('Name');
});
