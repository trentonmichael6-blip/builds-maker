import { Piece, beats, findBeaten, findSimilar, isSimilar } from './compare';
import { addUp, countUp, setCounts, statPriority } from './picker';

const p = (id: string, stats: number[], more: Partial<Piece> = {}): Piece => ({
  id,
  slot: 1,
  classType: 1,
  setHash: 5,
  stats,
  perks: [],
  tier: 5,
  power: 400,
  ...more,
});
const none = () => false;

test('a piece beats another only when nothing is lost', () => {
  const a = p('1', [30, 25, 20]);
  expect(beats(p('2', [30, 25, 21]), a)).toBe('better');
  expect(beats(p('2', [30, 25, 20]), a)).toBe('same');
  expect(beats(p('2', [40, 40, 19]), a)).toBe(false);
  expect(beats(p('2', [40, 40, 40], { setHash: 6 }), a)).toBe(false);
  expect(beats(p('2', [40, 40, 40], { exotic: 9 }), a)).toBe(false);
  expect(beats(p('2', [40, 40, 40], { slot: 2 }), a)).toBe(false);
  expect(beats(p('2', [40, 40, 40], { tier: 4 }), a)).toBe(false);
});

test('tuning, artifice, mod slots and fixed perks count', () => {
  const b = p('2', [40, 40, 40]);
  expect(beats(b, p('1', [30, 25, 20], { tuning: 7 }))).toBe(false);
  expect(beats({ ...b, tuning: 'any' }, p('1', [30, 25, 20], { tuning: 7 }))).toBe('better');
  expect(beats(b, p('1', [30, 25, 20], { artifice: true }))).toBe(false);
  expect(beats(b, p('1', [30, 25, 20], { modSlot: 'raid' }))).toBe(false);
  expect(beats(b, p('1', [30, 25, 20], { perks: [3] }))).toBe(false);
  expect(beats({ ...b, stats: [30, 25, 20], tuning: 7 }, p('1', [30, 25, 20]))).toBe('better');
});

test('beaten pieces point at one that stays, and copies lose only one', () => {
  const list = findBeaten([p('1', [1, 1]), p('2', [2, 2]), p('3', [3, 3]), p('4', [3, 3])], none);
  expect(list.map((b) => [b.piece.id, b.by.id])).toEqual([
    ['1', '4'],
    ['2', '4'],
    ['3', '4'],
  ]);
});

test('protected pieces are never listed, and win ties', () => {
  const list = findBeaten([p('1', [3, 3]), p('2', [3, 3]), p('3', [4, 4])], (id) => id === '1');
  expect(list.map((b) => b.piece.id)).toEqual(['2']);
});

test('near copies are grouped around the best one', () => {
  expect(isSimilar(p('1', [30, 25, 20]), p('2', [28, 25, 22]))).toBe(true);
  expect(isSimilar(p('1', [30, 25, 20]), p('2', [25, 30, 20]))).toBe(false);
  expect(isSimilar(p('1', [30, 25, 20]), p('2', [30, 25, 20], { tuning: 2 }))).toBe(false);
  const g = findSimilar([p('1', [28, 25, 21]), p('2', [30, 25, 20]), p('3', [5, 5, 60])], none);
  expect(g).toHaveLength(1);
  expect(g[0].keep.id).toBe('2');
  expect(g[0].others.map((o) => o.id)).toEqual(['1']);
  expect(findSimilar([p('1', [28, 25, 21]), p('2', [30, 25, 20])], () => true)).toEqual([]);
});

test('adding up a set caps at 200 and counts the rest as waste', () => {
  const r = addUp([1, 2], [{ 1: 150, 2: 20 }, { 1: 40 }], [{ 1: 10 }, { 1: 5, 2: -5 }], { 2: -20 });
  expect(r).toEqual({ stats: [200, 0], total: 200, waste: 5 });
});

test('small helpers', () => {
  expect(statPriority([1, 2, 3], { 3: 100, 2: 50 })).toEqual([3, 2, 1]);
  expect(
    setCounts([
      { hash: 0, count: 2 },
      { hash: 4, count: 2 },
      { hash: 5, count: 2 },
    ]),
  ).toEqual({
    4: 2,
    5: 2,
  });
  expect(countUp(['a', 'b', 'b'])).toEqual([
    { name: 'b', count: 2 },
    { name: 'a', count: 1 },
  ]);
});
