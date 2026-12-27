import { bungieLinks, matchLink } from './bungie-links';

test('only goes to Bungie', () => {
  for (const url of [...Object.values(bungieLinks), matchLink('16000000000')!]) {
    expect(new URL(url).origin).toMatch(/^https:\/\/(?:www|safety)\.bungie\.net$/);
  }
});

test('a match link needs a match number', () => {
  expect(matchLink('16000000000')).toBe('https://www.bungie.net/en/PGCR/16000000000');
  for (const bad of [undefined, '', 'abc', '1/../../x', '1?next=https://evil.test', '1 2']) {
    expect(matchLink(bad)).toBeUndefined();
  }
});
