import { readEdits, readTimer } from './saved';

test('anything odd in the browser is left out', () => {
  const clean = { since: null, before: 0, down: true, unsaved: {} };
  for (const bad of [null, 5, 'x', [], {}, { unsaved: null, before: -5, since: 'x' }]) {
    expect(readTimer(bad)).toEqual(clean);
  }
  expect(
    readTimer({ since: 9, before: 4, down: false, unsaved: { a: 1, b: null, c: 'x' } }),
  ).toEqual({ since: 9, before: 4, down: false, unsaved: { a: 1, b: null } });
  for (const bad of [null, 5, [], { title: { text: 5 } }, { title: null }]) {
    expect(readEdits(bad)).toEqual({});
  }
  expect(readEdits({ title: { text: 'a', from: 'b' } })).toEqual({
    title: { text: 'a', from: 'b' },
  });
});
