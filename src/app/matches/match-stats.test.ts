import { DestinyHistoricalStatsPeriodGroup } from 'bungie-api-ts/destiny2';
import {
  Match,
  MatchLog,
  activeBuild,
  bestMatch,
  buildFor,
  cleanLog,
  compareMatches,
  emptyLog,
  importLog,
  latestSession,
  listSessions,
  recordOf,
  saveMatches,
  sessionMatches,
  splitVersion,
  startTesting,
  stopTesting,
  summarize,
  takenOut,
  tally,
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

test('a session keeps its own matches, even one that shows up after it was stopped', () => {
  let log = startTesting(emptyLog, { name: 'A', version: '1' }, 100);
  log = saveMatches(log, [match('early', 90), match('one', 110), match('two', 120)]);
  log = stopTesting(log, 200);
  // Started before Stop, seen after it
  log = saveMatches(log, [match('late', 199), match('next', 200)]);
  const [first] = listSessions(log);
  expect(sessionMatches(log, first).map((m) => m.id)).toEqual(['late', 'two', 'one']);

  log = { ...log, notes: { two: { build: '' }, one: { note: 'close one' } } };
  expect(sessionMatches(log, first).map((m) => m.id)).toEqual(['late', 'one']);
  expect(takenOut(log, first).map((m) => m.id)).toEqual(['two']);

  // The same build again is a session of its own
  log = saveMatches(startTesting(log, { name: 'A', version: '1' }, 300), [match('b', 310)]);
  expect(listSessions(log).map((s) => s.start)).toEqual([300, 100]);
  expect(sessionMatches(log, latestSession(log)!).map((m) => m.id)).toEqual(['b']);
  expect(sessionMatches(log, first)).toHaveLength(2);
});

test('the running session comes first, then the last one', () => {
  expect(latestSession(emptyLog)).toBeUndefined();
  const a = startTesting(emptyLog, { name: 'A', version: '1' }, 100);
  expect(latestSession(a)).toMatchObject({ start: 100, end: undefined });
  const b = stopTesting(startTesting(stopTesting(a, 200), { name: 'B', version: '1' }, 300), 400);
  expect(latestSession(b)?.build.name).toBe('B');
});

test('picks up the posted build when a version is tested again', () => {
  const log = startTesting(emptyLog, { name: 'A', version: '1' }, 100);
  const again = startTesting(log, { name: 'a', version: '1', buildId: 'abc' }, 200);
  expect(again.builds).toHaveLength(1);
  expect(again.builds[0]).toMatchObject({ name: 'A', buildId: 'abc' });
  expect(startTesting(again, { name: 'A', version: '1' }, 300).builds[0].buildId).toBe('abc');
});

test('adds up a record for both kinds of matches', () => {
  const run = (id: string, finished: boolean, mode = 3): Match => {
    const { won: _, ...m } = match(id, 1);
    return { ...m, pvp: false, mode, finished };
  };
  expect(recordOf(tally([]))).toMatchObject([{ value: '0-0' }]);
  expect(recordOf(tally([match('a', 1), match('b', 1, 1, 1, false)]))).toEqual([
    { label: 'Won-lost', value: '1-1', spoken: '1 won, 1 lost' },
  ]);
  // Free roam isn't a run
  const runs = [run('a', true), run('b', false), run('c', false, 6)];
  expect(recordOf(tally(runs))).toMatchObject([{ value: '1 of 2' }]);
  expect(recordOf(tally([...runs, match('d', 1)]))).toHaveLength(2);
});

test('finds the best match', () => {
  expect(bestMatch([])).toBeUndefined();
  const list = [match('a', 1, 10, 5), match('b', 2, 20, 10), match('c', 3, 4, 4)];
  expect(bestMatch(list)?.id).toBe('b');
  expect(bestMatch([match('a', 1, 0, 0), match('b', 1, 0, 3)])?.id).toBe('a');
});

test('garbage in the browser is left out, and a good log comes back as it was', () => {
  for (const x of [undefined, null, 5, 'x', [], {}, { builds: 5, matches: [], notes: 'x' }]) {
    expect(cleanLog(x)).toEqual(emptyLog);
  }
  const log = saveMatches(startTesting(emptyLog, { name: 'A', version: '1' }, 100), [
    match('m', 150),
  ]);
  expect(cleanLog(log)).toBe(log);
  const [good] = log.builds;
  const bad = {
    builds: [
      null,
      { id: 5 },
      { ...good, sessions: [null, { start: 'x' }, { start: 1e99 }, { start: 100 }] },
    ],
    matches: { ...log.matches, x: null, y: { id: 'z' }, w: { ...match('w', 1e99) } },
    notes: { m: { feel: 'x' }, n: { note: {} }, o: { feel: 3 } },
  };
  expect(cleanLog(bad)).toEqual({ ...log, notes: { o: { feel: 3 } } });
});
