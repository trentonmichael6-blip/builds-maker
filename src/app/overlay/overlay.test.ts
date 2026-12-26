import { jest } from '@jest/globals';
import { BungieError } from 'app/bungie-api/http-client';
import { Match, emptyLog, saveMatches, startTesting, stopTesting } from 'app/matches/match-stats';
import {
  cleanData,
  cleanLook,
  counted,
  lookFrom,
  sameSession,
  sessionToSend,
} from './overlay-data';
import {
  Watched,
  backOff,
  bungieWait,
  delayWords,
  look,
  loop,
  minute,
  nothingYet,
  serverWait,
} from './watch';

const T = 1_800_000_000_000;
const match = (id: string, min: number, o: Partial<Match> = {}): Match => ({
  id,
  time: T + min * minute,
  map: 1,
  mode: 10,
  pvp: true,
  k: 10,
  d: 5,
  a: 2,
  length: 600,
  won: true,
  ...o,
});
const session = { name: 'A', version: '1', start: T, out: [] as string[] };
const data = (o = {}) =>
  cleanData({ session, account: { type: 3, id: '9', characters: ['a', 'b'] }, ...o })!;

describe('options', () => {
  test('garbage becomes the defaults', () => {
    const plain = { size: 'l', layout: 'bar', side: 'left', idle: 'last', hide: [] };
    for (const x of [
      undefined,
      null,
      5,
      [],
      { size: 9, hide: 'x' },
      { layout: {}, hide: [{}, 5] },
    ]) {
      expect(cleanLook(x)).toEqual(plain);
    }
    for (const x of [undefined, null, '<html>', {}, { account: 5 }, { account: {} }]) {
      expect(cleanData(x)).toBeUndefined();
    }
    expect(data({ session: { name: 5 } }).session).toBeNull();
  });
  test('the address wins', () => {
    const saved = cleanLook({ layout: 'box', hide: ['kd'] });
    expect(lookFrom(saved, new URLSearchParams())).toEqual(saved);
    expect(lookFrom(saved, new URLSearchParams('layout=bar&size=huge&hide=delay,x'))).toMatchObject(
      {
        layout: 'bar',
        size: 'l',
        hide: ['delay'],
      },
    );
    expect(lookFrom(saved, new URLSearchParams('hide=')).hide).toEqual([]);
  });
});

test('counts what the session has, minus what was taken out', () => {
  const list = [
    match('before', -1),
    match('a', 1),
    match('b', 20),
    match('pve', 30, { pvp: false, won: undefined, finished: true }),
    match('gambit', 40, { pvp: false }),
    match('after', 60),
  ];
  const s = { ...session, end: T + 60 * minute, out: ['b'] };
  const ids = (kinds: 'all' | 'pvp' | 'gambit' | 'pve') => counted(list, s, kinds).map((m) => m.id);
  expect(ids('all')).toEqual(['gambit', 'pve', 'a']);
  expect(ids('pvp')).toEqual(['a']);
  expect(ids('gambit')).toEqual(['gambit']);
  expect(ids('pve')).toEqual(['pve']);
});

test('sends a session the server takes, whatever the build is called', () => {
  expect(sessionToSend(emptyLog)).toBeNull();
  let log = startTesting(emptyLog, { name: `${'🔥'.repeat(40)}`, version: '1.2.3.4.5.6' }, T + 0.5);
  log = saveMatches(log, [match('1', 1), match('2', 2)]);
  log = { ...stopTesting(log, T + 9 * minute), notes: { 1: { build: '' } } };
  const s = sessionToSend(log)!;
  expect(s.name).toBe('🔥'.repeat(30));
  expect(s.version).toHaveLength(10);
  expect(Number.isInteger(s.start)).toBe(true);
  expect(s.out).toEqual(['1']);
  expect(sameSession(s, { ...s, out: [] })).toBe(true);
  expect(sameSession(s, null)).toBe(false);
});

describe('watching', () => {
  /** A stand-in for Bungie.net that keeps what each character played */
  const world = () => {
    const played: Record<string, Match[]> = { a: [], b: [] };
    const asked: [string, number, number][] = [];
    const get = async (_: unknown, id: string, count: number, page = 0) => {
      asked.push([id, count, page]);
      const all = played[id].toSorted((x, y) => y.time - x.time);
      return all.slice(page * count, (page + 1) * count);
    };
    return { played, asked, get };
  };

  test('goes back to the start once, then only looks at the last few', async () => {
    const w = world();
    w.played.a = Array.from({ length: 60 }, (_, i) => match(`m${i}`, i - 20, { length: 30 }));
    let s = await look(nothingYet, data(), () => T + 60 * minute, w.get);
    expect(Object.keys(s.matches)).toHaveLength(40);
    expect(s.newest?.id).toBe('m59');
    expect(s.took).toBeUndefined();
    w.asked.length = 0;
    s = await look(s, data(), () => T + 61 * minute, w.get);
    expect(w.asked).toEqual([
      ['a', 10, 0],
      ['b', 10, 0],
    ]);
    // A long gap means something could have slipped by
    w.asked.length = 0;
    await look(s, data(), () => T + 200 * minute, w.get);
    expect(w.asked[0]).toEqual(['a', 25, 0]);
  });

  test('measures the delay only when it saw the match arrive', async () => {
    const w = world();
    let s = await look(nothingYet, data(), () => T + 5 * minute, w.get);
    expect(delayWords(s, T + 5 * minute)).toEqual([
      'Matches show up a few minutes after they end',
      'Checked just now',
    ]);
    // Ends at 11, seen at 15
    w.played.b.push(match('x', 1));
    s = await look(
      s,
      data(),
      () => T + 13 * minute,
      async () => [],
    );
    s = await look(s, data(), () => T + 15 * minute, w.get);
    expect(s.took).toBe(4 * minute);
    expect(delayWords(s, T + 20 * minute)).toEqual([
      'Last match ended 9 min ago',
      'Took 4 min to show up',
      'Checked 5 min ago',
    ]);
    // It was away when this one came in, so it can't say
    w.played.b.push(match('y', 20));
    s = await look(s, data(), () => T + 40 * minute, w.get);
    expect(s.newest?.id).toBe('y');
    expect(s.took).toBeUndefined();
  });

  test('a new session starts from nothing, even when a character failed before', async () => {
    const w = world();
    w.played.a = [match('old', 1)];
    let s = await look(nothingYet, data(), () => T + 20 * minute, w.get);
    const later = data({ session: { ...session, start: T + 30 * minute } });
    let broken = true;
    const flaky = async (x: unknown, id: string, count: number, page?: number) => {
      if (id === 'b' && broken) {
        throw new Error('Not now');
      }
      return w.get(x, id, count, page);
    };
    w.played.b = Array.from({ length: 15 }, (_, i) => match(`n${i}`, 31 + i, { length: 30 }));
    s = await look(s, later, () => T + 60 * minute, flaky);
    expect(s.matches).toEqual({});
    broken = false;
    s = await look(s, later, () => T + 61 * minute, flaky);
    expect(Object.keys(s.matches)).toHaveLength(15);
  });

  test('keeps the numbers when Bungie.net is down, and says when the history is private', async () => {
    const w = world();
    w.played.a = [match('x', 1)];
    const s = await look(nothingYet, data(), () => T + 20 * minute, w.get);
    const down = () => Promise.reject(new SyntaxError('Unexpected token <'));
    await expect(look(s, data(), () => T, down)).rejects.toThrow('Unexpected');
    const closed = () =>
      Promise.reject(new BungieError({ ErrorCode: 1665 }, { url: '' } as Request));
    const p = await look(s, data(), () => T + 21 * minute, closed);
    expect(p.private).toBe(true);
    expect(delayWords(p, T)).toEqual(["Can't see matches: this Destiny history is private"]);
    expect((await look(p, data(), () => T + 22 * minute, w.get)).private).toBe(false);
  });

  test('stays the same size over a long day', async () => {
    const w = world();
    let s: Watched = nothingYet;
    for (let min = 0; min < 360; min++) {
      if (min % 12 === 0) {
        w.played.a.push(match(`m${min}`, min));
      }
      s = await look(s, data(), () => T + min * minute, w.get);
    }
    expect(Object.keys(s.matches)).toHaveLength(30);
    expect(s.characters.a.ids.length).toBeLessThanOrEqual(10);
  });
});

test('how often it asks', () => {
  expect(serverWait(0)).toBe(minute);
  expect(serverWait(60 * minute)).toBe(2 * minute);
  expect([0, 1, 9].map(backOff)).toEqual([minute, 2 * minute, 5 * minute]);
  expect(bungieWait(session, T + 9e9)).toBe(minute);
  expect(bungieWait({ ...session, end: T }, T + 10 * minute)).toBe(minute);
  expect(bungieWait({ ...session, end: T }, T + 60 * minute)).toBe(5 * minute);
});

test('a job never runs twice at once, and stops when told', async () => {
  jest.useFakeTimers();
  let running = 0;
  let most = 0;
  let runs = 0;
  const l = loop(async () => {
    most = Math.max(most, ++running);
    await new Promise((r) => {
      setTimeout(r, 100);
    });
    running--;
    if (++runs === 2) {
      throw new Error('once');
    }
    return 1000;
  });
  l.run();
  l.run();
  l.run();
  await jest.advanceTimersByTimeAsync(250);
  expect([runs, most]).toEqual([2, 1]);
  // The second one threw, which waits a minute
  await jest.advanceTimersByTimeAsync(minute + 150);
  expect(runs).toBe(3);
  l.stop();
  await jest.advanceTimersByTimeAsync(10 * minute);
  expect(runs).toBe(3);
  expect(jest.getTimerCount()).toBe(0);
  jest.useRealTimers();
});
