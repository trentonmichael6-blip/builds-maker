import { emptyLog, Match } from 'app/matches/match-stats';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import { candidates, cleanResults, headline, Joined, noResults, prune, shortStats } from './stats';

const match = (id: string, o: Partial<Match> = {}, classType = DestinyClass.Hunter) => ({
  id,
  time: Number(id),
  map: 1,
  mode: 73,
  pvp: true,
  k: 5,
  d: 5,
  a: 1,
  length: 600,
  won: true,
  classType,
  ...o,
});
const build: Joined = { id: 'x', mode: 'PvP', classType: DestinyClass.Hunter };
const other: Joined = { ...build, id: 'y' };
const stats = {
  matches: 0,
  players: 1,
  decided: 0,
  wins: 0,
  runs: 0,
  clears: 0,
  k: 0,
  d: 0,
  a: 0,
};

test('asks only about matches that could count', () => {
  const list = [
    match('1'),
    match('2', { k: 0 }),
    match('3', { pvp: false, won: undefined, finished: true }),
    match('4', {}, DestinyClass.Titan),
    match('5', { pvp: false }),
    match('6'),
    match('7'),
  ];
  const state = { ...noResults, seen: { x: ['6'] }, counted: { 7: 'y' } };
  expect(candidates(build, list, state, emptyLog)).toEqual(['1']);
  expect(candidates({ ...build, mode: 'Raid' }, list, noResults, emptyLog)).toEqual(['3']);
  expect(candidates({ ...build, mode: 'Gambit' }, list, noResults, emptyLog)).toEqual(['5']);
  expect(
    candidates(
      { ...build, mode: 'Any', classType: DestinyClass.Unknown },
      list,
      noResults,
      emptyLog,
    ),
  ).toHaveLength(6);
});

test('a match tested as another build goes there', () => {
  const log = {
    ...emptyLog,
    builds: [{ id: 't', name: 'Y', version: '1', buildId: 'y', sessions: [{ start: 5 }] }],
  };
  const state = { ...noResults, builds: [build, other] };
  expect(candidates(build, [match('1'), match('9')], state, log)).toEqual(['1']);
  expect(candidates(other, [match('9')], state, log)).toEqual(['9']);
  expect(candidates(build, [match('9')], { ...state, builds: [build] }, log)).toEqual(['9']);
});

test('old answers are dropped', () => {
  const state = {
    ...noResults,
    builds: [build],
    seen: { x: ['1', '2'], gone: ['2'] },
    counted: { 1: 'x', 2: 'x' },
  };
  const p = prune(state, new Set(['2']));
  expect(p.seen).toEqual({ x: ['2'] });
  expect(p.counted).toEqual({ 2: 'x' });
});

test('numbers stay honest when there are few matches', () => {
  expect(shortStats({})).toBeUndefined();
  const few = { ...stats, matches: 1, decided: 1, wins: 1, k: 10, d: 0 };
  expect(shortStats({ stats: few })).toBe('10.00 K/D in 1 match');
  expect(headline(few)[0]).toEqual({ label: 'Won', value: '1 of 1', note: undefined });
  const many = { ...stats, matches: 20, decided: 20, wins: 11, k: 30, d: 20 };
  expect(shortStats({ stats: many })).toBe('55% wins, 1.50 K/D in 20 matches');
  const pve = { ...stats, matches: 4, runs: 4, clears: 3, k: 400, d: 6 };
  expect(shortStats({ stats: pve })).toBe('3 of 4 runs finished');
  expect(headline(pve).map((h) => h.value)).toEqual(['3 of 4', '100', '1.5']);
});

test('saved results that make no sense are read as empty', () => {
  for (const bad of [null, 5, 'x', [], {}, { builds: 'x' }]) {
    expect(cleanResults(bad)).toEqual(noResults);
  }
  expect(cleanResults({ builds: [build], seen: null })).toEqual({ ...noResults, builds: [build] });
  const good = { builds: [build], seen: { x: ['1'] }, counted: { 1: 'x' }, last: 3 };
  expect(cleanResults(good)).toBe(good);
});
