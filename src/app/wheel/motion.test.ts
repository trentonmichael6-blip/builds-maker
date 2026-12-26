import { LOCK, Path, pegs, position, speed } from './motion';

const path: Path = { from: 14, to: 110.38, ms: 8800 };

test('it starts and stops where it should, and locks to the middle of the slice', () => {
  expect(position(path, -5)).toBe(14);
  expect(position(path, 0)).toBe(14);
  expect(position(path, path.ms)).toBeCloseTo(110.38, 5);
  expect(position(path, path.ms + LOCK)).toBe(110);
  expect(position(path, 1e9)).toBe(110);
});

test('after the pull back it only goes forward, without jumps, and slows down', () => {
  let last = position(path, 420);
  for (let t = 430; t <= path.ms; t += 10) {
    const p = position(path, t);
    expect(p).toBeGreaterThanOrEqual(last);
    expect(p - last).toBeLessThan(0.5);
    last = p;
  }
  expect(speed(path, 1200)).toBeGreaterThan(25);
  expect(speed(path, 6000)).toBeLessThan(speed(path, 3000));
  expect(speed(path, path.ms - 300)).toBeLessThan(1);
});

test('one tick for each peg, however the frames fall', () => {
  const all = pegs(path, 0, path.ms);
  expect(all).toHaveLength(96);
  const pieces: number[] = [];
  for (let t = 0; t < path.ms;) {
    const next = Math.min(path.ms, t + 7 + ((t * 13) % 90));
    pieces.push(...pegs(path, t, next));
    t = next;
  }
  expect(pieces).toHaveLength(all.length);
  for (const [i, t] of pieces.entries()) {
    expect(t).toBeCloseTo(all[i], 0);
  }
  expect(all.at(-1)! - all.at(-2)!).toBeGreaterThan(200);
  // Locking to the middle never passes another peg
  expect(pegs(path, path.ms, path.ms + LOCK)).toHaveLength(0);
});
