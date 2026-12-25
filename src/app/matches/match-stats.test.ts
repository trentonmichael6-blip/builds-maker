import { DestinyHistoricalStatsPeriodGroup } from 'bungie-api-ts/destiny2';
import {
  Match,
  MatchLog,
  activeBuild,
  buildFor,
  compareMatches,
  emptyLog,
  importLog,
  saveMatches,
  splitVersion,
  startTesting,
  stopTesting,
  summarize,
  toMatch,
} from './match-stats';

const match = (id: string, time: number, k = 10, d = 5, won = true): Match => ({
  id,
  time,
  map: 1,
  mode: 10,
  pvp: true,
  k,
  d,
  a: 2,
  length: 600,
  won,
});
const raw = (modes: number[], values: Record<string, number>) =>
  ({
    period: '2026-12-24T20:00:00Z',
    activityDetails: { referenceId: 5, instanceId: '9', mode: modes[0], modes },
    values: Object.fromEntries(
      Object.entries(values).map(([k, value]) => [k, { basic: { value, displayValue: '' } }]),
    ),
  }) as unknown as DestinyHistoricalStatsPeriodGroup;

test('reads a PvP and a PvE match', () => {
  expect(toMatch(raw([10, 5], { kills: 12, deaths: 6, assists: 3, standing: 0 }))).toMatchObject({
    k: 12,
    d: 6,
    a: 3,
    pvp: true,
    won: true,
  });
  expect(toMatch(raw([10, 5], { standing: 1 })).won).toBe(false);
  const pve = toMatch(raw([3, 7], { completed: 1, completionReason: 0 }));
  expect(pve.won).toBeUndefined();
  expect(pve.finished).toBe(true);
});

test('matches attach to the build being tested, unless picked by hand', () => {
  let log: MatchLog = startTesting(emptyLog, { name: 'Daybreak', version: '4.2' }, 100);
  const first = log.builds[0].id;
  log = startTesting(log, { name: 'Daybreak', version: '4.3' }, 200);
  const second = log.builds[0].id;
  expect(buildFor(match('a', 50), log)).toBeUndefined();
  expect(buildFor(match('b', 150), log)).toBe(first);
  expect(buildFor(match('c', 250), log)).toBe(second);
  expect(buildFor(match('c', 250), { ...log, notes: { c: { build: '' } } })).toBeUndefined();
  expect(buildFor(match('c', 250), { ...log, notes: { c: { build: first } } })).toBe(first);
  expect(activeBuild(log)?.id).toBe(second);
  log = stopTesting(log, 300);
  expect(activeBuild(log)).toBeUndefined();
  expect(buildFor(match('d', 350), log)).toBeUndefined();
  // Going back to an old version adds to it
  log = startTesting(log, { name: 'daybreak ', version: '4.2' }, 400);
  expect(log.builds).toHaveLength(2);
  expect(buildFor(match('e', 450), log)).toBe(first);
});

test('only saves matches that matter', () => {
  const log = startTesting(emptyLog, { name: 'A', version: '1' }, 100);
  const saved = saveMatches(log, [match('old', 50), match('new', 150)]);
  expect(Object.keys(saved.matches)).toEqual(['new']);
  expect(saveMatches(saved, [match('new', 150)])).toBe(saved);
});

test('adds up totals, not averages of averages', () => {
  const s = summarize([match('a', 1, 20, 5), match('b', 2, 0, 5, false)], { a: { feel: 4 } });
  expect(s).toMatchObject({ matches: 2, kd: 2, kda: 2.4, winRate: 0.5, feel: 4 });
  expect(summarize([match('a', 1, 7, 0)], {}).kd).toBe(7);
  expect(summarize([], {}).winRate).toBeUndefined();
});

test('does not call a winner too early', () => {
  const list = (n: number, k: number) =>
    Array.from({ length: n }, (_, i) => match(String(i), i, k + (i % 3), 10));
  expect(compareMatches(list(4, 30), list(12, 5))).toEqual({ kind: 'few', needA: 6, needB: 0 });
  expect(compareMatches(list(12, 10), list(12, 10))).toEqual({ kind: 'close' });
  expect(compareMatches(list(12, 20), list(12, 10))).toEqual({ kind: 'ahead', who: 'a' });
  expect(compareMatches(list(12, 10), list(12, 20))).toEqual({ kind: 'ahead', who: 'b' });
});

test('exports and imports', () => {
  const log = saveMatches(startTesting(emptyLog, { name: 'A', version: '1' }, 100), [
    match('m', 150),
  ]);
  const back = importLog(emptyLog, JSON.stringify(log));
  expect(back.matches).toEqual(log.matches);
  expect(activeBuild(back)).toBeUndefined();
  expect(importLog(log, JSON.stringify(log)).builds).toHaveLength(1);
  expect(() => importLog(emptyLog, '{"loadouts":[]}')).toThrow("isn't a match log");
  expect(() => importLog(emptyLog, 'nope')).toThrow("isn't a match log");
});

test('splits a version off a name', () => {
  expect(splitVersion('Daybreak 4.2')).toEqual({ name: 'Daybreak', version: '4.2' });
  expect(splitVersion('Black Prism v0.3')).toEqual({ name: 'Black Prism', version: '0.3' });
  expect(splitVersion('Grapple Punch')).toEqual({ name: 'Grapple Punch', version: '1.0' });
});
