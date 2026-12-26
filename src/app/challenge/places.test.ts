import { Entry } from './client';
import { mostlyNew, ordinal, standing, ties } from './places';

const entry = (title: string, place: number | null, up: number, fun = 0, o = {}): Entry => ({
  build: { id: title, title, version: '1.0', classType: 1, mode: 'PvP' },
  author: { id: title, name: title },
  up,
  fun,
  place,
  judge: false,
  out: false,
  hidden: false,
  why: '',
  ...o,
});

test('ordinals', () => {
  expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 111].map(ordinal)).toEqual(
    '1st 2nd 3rd 4th 10th 11th 12th 13th 21st 22nd 111th'.split(' '),
  );
});

test('ties say what decided them, only where a top 5 place was at stake', () => {
  expect(ties([entry('A', 1, 3), entry('B', 2, 2, 1), entry('C', 3, 1)])).toEqual([
    'A and B tied on 3 points. A has more upvotes, so it is 1st.',
  ]);
  expect(ties([entry('A', 1, 1), entry('B', 2, 1)])).toEqual([
    'A and B tied on 1 point. A entered first, so it is 1st.',
  ]);
  const six = [9, 8, 7, 6, 2, 2, 2].map((n, i) => entry(`E${i}`, i + 1, n));
  expect(ties(six)).toEqual(['E4 and E5 tied on 2 points. E4 entered first, so it is 5th.']);
  expect(ties([entry('A', null, 0), entry('B', null, 0)])).toEqual([]);
});

test('a warning needs more than half the points', () => {
  expect(mostlyNew({ up: 2, fun: 0, newPoints: 1 })).toBe(false);
  expect(mostlyNew({ up: 2, fun: 1, newPoints: 2 })).toBe(true);
  expect(mostlyNew({ up: 0, fun: 0, newPoints: 0 })).toBe(false);
  expect(mostlyNew({ up: 5, fun: 0 })).toBe(false);
});

test('live standings leave out the owner and builds without points', () => {
  const list = [entry('Me', null, 9, 0, { judge: true }), entry('A', null, 1), entry('B', null, 0)];
  expect(standing(list).map((e) => e.build.title)).toEqual(['A']);
});
