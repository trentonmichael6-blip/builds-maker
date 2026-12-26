import { DestinyClass } from 'bungie-api-ts/destiny2';
import {
  Beat,
  Played,
  Target,
  explain,
  findTries,
  nothingToSend,
  outcome,
  scoreOf,
  showScore,
} from './scores';

const target: Target = {
  user: { id: '1', name: 'Someone#0001' },
  metric: 'kills',
  mode: 73,
  version: '1.0',
  score: 20,
  k: 20,
  d: 10,
  a: 1,
  at: 50,
  created: 100,
};
const build = { mode: 'PvP' as const, classType: DestinyClass.Hunter };
const m = (id: string, k: number, d: number, o: Partial<Played> = {}): Played => ({
  id,
  time: 200,
  map: 1,
  mode: 73,
  pvp: true,
  k,
  d,
  a: 0,
  length: 600,
  won: true,
  classType: DestinyClass.Hunter,
  ...o,
});
const none = new Set<string>();
const mine = (score: number): Beat['mine'] => ({ score, k: score, d: 1, a: 0, at: 1, place: 1 });

test('sends only matches that could be a new best, best first', () => {
  const list = [
    m('low', 5, 1),
    m('best', 30, 9),
    m('good', 25, 9),
    m('early', 99, 1, { time: 99 }),
    m('trials', 99, 1, { mode: 84 }),
    m('titan', 99, 1, { classType: DestinyClass.Titan }),
    m('checked', 98, 1),
  ];
  const find = (b: Beat['mine']) =>
    findTries(build, { target, mine: b }, list, new Set(['checked']));
  expect(find(null).better.map((t) => t.id)).toEqual(['best', 'good', 'low']);
  expect(find(mine(25)).better.map((t) => t.id)).toEqual(['best']);
  expect(find(mine(30)).better).toEqual([]);
  expect(find(null).played).toBe(4);
});

test('K/D needs 10 kills, handles no deaths, and rounds like the server', () => {
  const kd = { target: { ...target, metric: 'kd' as const, score: 2 }, mine: null };
  const tries = findTries(build, kd, [m('one', 1, 0), m('ten', 10, 0), m('nine', 9, 1)], none);
  expect(tries.better).toEqual([{ id: 'ten', score: 10 }]);
  expect(scoreOf('kd', { k: 501, d: 250 })).toBe(2);
  expect(showScore('kd', 2)).toBe('2.00');
  expect(nothingToSend(findTries(build, kd, [m('one', 1, 0)], none), kd, 0)).toMatch(/10 kills/);
});

test('a run that failed is not sent', () => {
  const run = { mode: 3, pvp: false, won: undefined };
  const pve = { target: { ...target, mode: 3 }, mine: null };
  const list = [
    m('a', 90, 0, { ...run, finished: false }),
    m('b', 80, 0, { ...run, finished: true }),
  ];
  expect(findTries({ ...build, mode: 'PvE' }, pve, list, none).better).toEqual([
    { id: 'b', score: 80 },
  ]);
});

test('says why nothing counted', () => {
  expect(explain({ 1: 'guns', 2: 'part', 3: 'guns', 4: 'later' })).toBe(
    "2 matches didn't count: this build's guns got less than 60% of your gun kills. 1 match didn't count: you weren't there from start to finish.",
  );
  expect(nothingToSend({ played: 0, better: [] }, { target, mine: null }, 0)).toMatch(
    /Control.*behind/,
  );
  expect(nothingToSend({ played: 3, better: [] }, { target, mine: mine(25) }, 0)).toMatch(
    /beats your 25/,
  );
  expect(
    nothingToSend({ played: 1, better: [{ id: 'x', score: 1 }] }, { target, mine: null }, 0),
  ).toBe(null);
});

test('a tie is not a win', () => {
  const sent = (score: number, saved = true) =>
    outcome(
      {
        results: {},
        best: { score, k: score, d: 1, a: 0 },
        saved,
        state: { target, canSet: false, top: [], tried: 4, beaten: 1, mine: mine(score) },
      },
      target,
    );
  expect(sent(21)).toMatchObject({
    kind: 'beat',
    title: 'You beat it with 21 kills',
    body: "You're number 1 of 4.",
  });
  expect(sent(20).title).toMatch(/tied/);
  expect(sent(17).body).toMatch(/^3 short/);
  expect(sent(30, false).kind).toBe('nothing');
});
