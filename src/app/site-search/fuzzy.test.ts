import { plain, score, search, typos } from './fuzzy';

const guns = [
  'Gjallarhorn',
  'The Last Word',
  'Thorn',
  'Bygones',
  'Ace of Spades',
  "Tommy's Matchbook",
  'Le Monarque',
  'Hawkmoon',
  'Fatebringer',
].map((title) => ({ title, name: plain(title) }));
const first = (q: string) => search(q, guns, 3).items[0]?.title;

test('counts wrong, missing, extra and swapped letters', () => {
  expect(typos('thorn', 'thorn', 2)).toBe(0);
  expect(typos('thron', 'thorn', 2)).toBe(1);
  expect(typos('torn', 'thorn', 2)).toBe(1);
  expect(typos('abc', 'xyz', 2)).toBe(3);
});

test.each([
  ['gjallarhorn', 'Gjallarhorn'],
  ['galarhorn', 'Gjallarhorn'],
  ['Gjallahorn', 'Gjallarhorn'],
  ['gjall', 'Gjallarhorn'],
  ['tommys', "Tommy's Matchbook"],
  ['tommy’s matchbok', "Tommy's Matchbook"],
  ['lastword', 'The Last Word'],
  ['ace spades', 'Ace of Spades'],
  ['hawkmon', 'Hawkmoon'],
  ['bygnoes', 'Bygones'],
  ['fatbringer', 'Fatebringer'],
])('%s finds %s', (typed, title) => {
  expect(first(typed)).toBe(title);
});

test('nonsense and nothing find nothing', () => {
  expect(first('zzzzqqq')).toBeUndefined();
  expect(first('')).toBeUndefined();
  expect(first('   ')).toBeUndefined();
  expect(first('!!!')).toBeUndefined();
  expect(first('a'.repeat(500))).toBeUndefined();
});

test('a name beats a word that only describes it', () => {
  const name = score('solar', { name: 'solar plexus' });
  expect(name).toBeGreaterThan(score('solar', { name: 'sunshot', more: 'solar hand cannon' }));
});
