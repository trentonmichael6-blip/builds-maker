import { Note } from './client';
import { ago, sentence, target } from './words';

const note = (o: Partial<Note>): Note => ({
  ids: [1],
  kind: 'comment',
  build: { id: 'b', title: 'Sunline' },
  people: [{ id: '1', name: 'Ana' }],
  names: 1,
  n: 1,
  count: 1,
  at: 0,
  read: false,
  ...o,
});
const people = ['Ana', 'Bo', 'Cy'].map((name) => ({ id: name, name }));

test('grouped names read naturally', () => {
  expect(sentence(note({}))).toBe('Ana left a comment on Sunline');
  expect(sentence(note({ count: 3 }))).toBe('Ana left 3 comments on Sunline');
  expect(sentence(note({ kind: 'follow', people, names: 2 }))).toBe('Ana and Bo followed you');
  expect(sentence(note({ kind: 'follow', people, names: 3 }))).toBe(
    'Ana, Bo and 1 other followed you',
  );
  expect(sentence(note({ kind: 'follow', people, names: 9 }))).toBe(
    'Ana, Bo and 7 others followed you',
  );
});

test('upvotes never name anyone, even if a name slipped through', () => {
  expect(sentence(note({ kind: 'votes', n: 1000 }))).toBe('Sunline reached 1,000 upvotes');
});

test('challenge news leads to the right page', () => {
  const challenge = { id: 'c', title: 'Gun week' };
  const won = note({ kind: 'won', n: 2, challenge });
  expect(sentence(won)).toBe('You placed 2nd in Gun week with Sunline');
  // Everyone who won before there was a top 5 has a 1 here
  expect(sentence(note({ kind: 'won', challenge }))).toBe(
    'You placed 1st in Gun week with Sunline',
  );
  expect(target(won)).toBe('../challenge/c');
  const tested = note({ kind: 'tested', challenge });
  expect(sentence(tested)).toBe('Sunline was tested in the video for Gun week');
  expect(target(tested)).toBe('../challenge/c');
  expect(target(note({ kind: 'challenge', what: 'results', challenge }))).toBe('../challenge/c');
  expect(target(note({ kind: 'challenge', what: 'start', challenge }))).toBe('../challenge');
});

test('an idea that was picked or filmed', () => {
  const idea = { id: 'i', title: 'Only swords' };
  const picked = note({ kind: 'idea', build: undefined, what: 'picked', idea });
  expect(sentence(picked)).toBe('Ana picked your idea: Only swords');
  expect(sentence({ ...picked, what: 'filmed' })).toBe('Ana filmed your idea: Only swords');
  expect(target(picked)).toBe('../ideas?idea=i');
});

test('links and times', () => {
  expect(target(note({ kind: 'votes' }))).toBe('../builds/b');
  expect(target(note({ kind: 'won' }))).toBe('../challenge');
  expect(ago(0, 59_000)).toBe('just now');
  expect(ago(0, 60_000)).toBe('1 minute ago');
  expect(ago(0, 86_400_000 * 3)).toBe('3 days ago');
  // A clock that runs behind the server
  expect(ago(5000, 0)).toBe('just now');
});
