import { webcrypto } from 'node:crypto';
import { pick, shuffle } from './pick';

// The stand-in for crypto in our test setup only makes numbers up to 255. This is the real one.
const real = () => webcrypto.getRandomValues(new Uint32Array(1))[0];

test('every item is as likely as the others', () => {
  // Chi-squared is about n - 1 for a fair pick. This limit is so far out that a fair pick never
  // reaches it by chance, since a failing test stops the site from publishing.
  for (const n of [2, 3, 7, 47, 282]) {
    const expected = 1000;
    const seen = Array.from({ length: n }, () => 0);
    for (let i = 0; i < n * expected; i++) {
      seen[pick(n, real)!]++;
    }
    const chi = seen.reduce((sum, x) => sum + (x - expected) ** 2 / expected, 0);
    expect(chi).toBeLessThan(n - 1 + 7 * Math.sqrt(2 * (n - 1)) + 30);
  }
});

test('one item, no items, and nonsense', () => {
  expect(pick(1)).toBe(0);
  expect(pick(0)).toBeUndefined();
  expect(pick(-1)).toBeUndefined();
  expect(pick(1.5)).toBeUndefined();
  expect(pick(NaN)).toBeUndefined();
});

test('numbers past the last full set are drawn again', () => {
  // 2^32 = 3 * 1431655765 + 1, so for 3 only the very last number is left over
  const draws = [2 ** 32 - 1, 2 ** 32 - 1, 5];
  expect(pick(3, () => draws.shift()!)).toBe(2);
  expect(draws).toHaveLength(0);
  expect(pick(3, () => 2 ** 32 - 2)).toBe(2);
  expect(pick(2 ** 31, () => 2 ** 32 - 1)).toBe(2 ** 31 - 1);
});

test('shuffling keeps everything and moves it evenly', () => {
  const list = [1, 2, 3, 4, 5];
  const first = [0, 0, 0, 0, 0];
  for (let i = 0; i < 5000; i++) {
    const s = shuffle(list, real);
    expect(s.toSorted((a, b) => a - b)).toEqual(list);
    first[s[0] - 1]++;
  }
  expect(Math.min(...first)).toBeGreaterThan(800);
  expect(shuffle([])).toEqual([]);
});
