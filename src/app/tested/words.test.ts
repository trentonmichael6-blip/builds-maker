import { TestedBuild } from './client';
import {
  buildId,
  changes,
  clock,
  headline,
  positions,
  record,
  seconds,
  shortName,
  testedOnly,
} from './words';

const c = (n: number, o = {}) => ({ over: true, won: true, entries: Array(n).fill(0), ...o });

test('every result has its own line', () => {
  expect(headline(c(8), 5)).toBe('The top 5 out of 8 entries');
  expect(headline(c(5), 5)).toBe('The top 5');
  expect(headline(c(4), 3)).toBe('3 builds got votes, so 3 are being tested');
  expect(headline(c(4), 1)).toBe('1 build got votes, so 1 is being tested');
  expect(headline(c(4, { won: false }), 0)).toBe('No votes came in, so nothing placed');
  expect(headline(c(0, { won: false }), 0)).toBe('Nobody entered this one');
  expect(headline(c(0), 0)).toBe("The builds that placed aren't on the site anymore");
  expect(headline(c(0, { over: false }), 0)).toBe('No entries yet');
  expect(headline(c(2, { over: false }), 0)).toBe('No votes yet');
});

const build = (o: Partial<TestedBuild> = {}): TestedBuild => ({
  build: { id: 'b1', title: 'Sunline', version: '1.0', classType: 1, mode: 'PvP' },
  author: { id: '2', name: 'Ana#0001' },
  place: 1,
  pick: false,
  score: null,
  verdict: '',
  start: null,
  matches: null,
  wins: null,
  k: null,
  d: null,
  a: null,
  ...o,
});

test('after the video', () => {
  expect(headline(c(4), 3, true)).toBe('3 builds got votes, so 3 were tested');
  expect(headline(c(4), 1, true)).toBe('1 build got votes, so 1 was tested');
  expect(shortName('Ana#0001')).toBe('Ana');
});

test('times in a video', () => {
  expect([0, 65, 600, 3675].map(clock)).toEqual(['0:00', '1:05', '10:00', '1:01:15']);
  expect(['0:00', '1:05', '10:00', '1:01:15', ' 75:30 '].map(seconds)).toEqual([
    0, 65, 600, 3675, 4530,
  ]);
  expect(['', '65', '1:5', '1:75', 'a:bc', '1:75:00'].map(seconds)).toEqual(
    Array(6).fill(undefined),
  );
});

test('the numbers read well with some missing', () => {
  expect(record(build())).toBe('');
  expect(record(build({ matches: 1, wins: 0 }))).toBe('1 match, 0 wins');
  expect(record(build({ matches: 12, wins: 8, k: 82, d: 50, a: 20 }))).toBe(
    '12 matches, 8 wins, 1.64 K/D, 20 assists',
  );
  expect(record(build({ k: 5 }))).toBe('5 kills');
  expect(record(build({ k: 5, d: 0 }))).toBe('5.00 K/D');
});

test('ties share a position', () => {
  expect(positions([9, 7, 7, 2].map((points) => ({ points })))).toEqual([1, 2, 2, 4]);
  expect(positions([])).toEqual([]);
});

test('a pick can be a link or an ID', () => {
  expect(buildId('https://site.test/builds-maker/builds/abc123')).toBe('abc123');
  expect(buildId('https://site.test/x/1/d2/builds/abc123/?a=1')).toBe('abc123');
  expect(buildId(' abc123 ')).toBe('abc123');
  expect(buildId('https://site.test/')).toBeUndefined();
  expect(buildId('')).toBeUndefined();
});

test('only real changes are sent', () => {
  const b = build({ score: 8, start: 65, verdict: 'Good' });
  expect(changes([b], {})).toEqual([]);
  expect(changes([b], { b1: { score: '8', start: '1:05', verdict: 'Good ' } })).toEqual([]);
  expect(changes([b], { b1: { score: '8,5', start: '', k: '12', verdict: '' } })).toEqual([
    { build: 'b1', score: 8.5, start: null, k: 12, verdict: '' },
  ]);
  expect(changes([b], { b1: { start: '65' } })).toMatch(/like 4:05/);
  expect(changes([b], { b1: { k: 'many' } })).toMatch(/isn't a number/);
  expect(changes([b], { gone: { score: '1' } })).toEqual([]);
});

test('builds without a score wait until they have one', () => {
  const [a, b] = [build({ score: 5 }), build()];
  expect(testedOnly([a, b])).toEqual([a]);
  expect(testedOnly([b])).toEqual([b]);
});
