import { headline } from './words';

const c = (n: number, o = {}) => ({ over: true, won: true, entries: Array(n).fill(0), ...o });

test('every result has its own line', () => {
  expect(headline(c(8), 5)).toBe('The top 5 out of 8 entries');
  expect(headline(c(4), 3)).toBe('3 builds got votes, so 3 are being tested');
  expect(headline(c(4), 1)).toBe('1 build got votes, so 1 is being tested');
  expect(headline(c(4, { won: false }), 0)).toBe('No votes came in, so nothing placed');
  expect(headline(c(0, { won: false }), 0)).toBe('Nobody entered this one');
  expect(headline(c(0), 0)).toBe("The builds that placed aren't on the site anymore");
  expect(headline(c(0, { over: false }), 0)).toBe('No entries yet');
  expect(headline(c(2, { over: false }), 0)).toBe('No votes yet');
});
