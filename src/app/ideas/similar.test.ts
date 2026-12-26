import { Title } from './client';
import { buildIn, similar } from './similar';

const titles: Title[] = [
  ['a', 'Only swords in Trials', 5],
  ['b', 'Shotgun and a sword', 9],
  ['c', 'No jumping', 1],
].map(([id, title, votes]) => ({ id, title, votes, status: 'open' }) as Title);

test('an exact repeat is found whatever the capitals and marks', () => {
  expect(similar(' only SWORDS, in trials! ', titles).same?.id).toBe('a');
  expect(similar(' only SWORDS, in trials! ', titles).close).toEqual([]);
});

test('close ones come first by how close they are, then by votes', () => {
  expect(similar('sword', titles).close.map((t) => t.id)).toEqual(['b', 'a']);
  expect(similar('swords trials', titles).close.map((t) => t.id)).toEqual(['a', 'b']);
  expect(similar('Bows', titles)).toEqual({ same: undefined, close: [] });
});

test('nothing while there is too little to go on', () => {
  for (const typed of ['', 'a', '!!', '🔥🔥🔥', 'only the', '٠']) {
    expect(similar(typed, titles)).toEqual({ same: undefined, close: [] });
  }
});

test('build links', () => {
  expect(buildIn(' https://site.test/s/123/d2/builds/ab12?x=1 ')).toBe('ab12');
  expect(buildIn('ab12')).toBe('ab12');
  expect(buildIn('https://site.test/s/builds')).toBeUndefined();
  expect(buildIn('some words')).toBeUndefined();
});
