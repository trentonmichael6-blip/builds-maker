import { sensRange, turnDistance, verdict } from './aim';
import { Setup, mostPicked, videoFor } from './options';

test('full turn distance matches the known Destiny numbers', () => {
  // 800 DPI at sensitivity 4 is 43.3 cm
  expect(turnDistance(800, 4)).toBeCloseTo(43.3, 1);
  expect(turnDistance(1600, 5)).toBeCloseTo(17.3, 1);
});

test('says whether it fits the aim style', () => {
  expect(verdict(17.3, 'Wrist')).toBe('fits');
  expect(verdict(17.3, 'Arm')).toBe('fast');
  expect(verdict(70, 'Arm')).toBe('slow');
});

test('suggests whole numbers that land in the range', () => {
  const [low, high] = sensRange(1600, 'Wrist')!;
  expect([low, high]).toEqual([3, 5]);
  expect(turnDistance(1600, low)).toBeLessThanOrEqual(30);
  expect(turnDistance(1600, high)).toBeGreaterThanOrEqual(15);
  // So much DPI that even 1 is too fast
  expect(sensRange(16_000, 'Arm')).toBeUndefined();
});

test('most picked needs at least three answers', () => {
  const s = (shadow?: string) => ({ video: shadow ? { shadow } : {} }) as unknown as Setup;
  expect(mostPicked([s('Low'), s('Low')], 'PC')).toEqual([]);
  expect(mostPicked([s('Low'), s('Low'), s()], 'PC')).toEqual([]);
  expect(mostPicked([s('Low'), s('Low'), s('High')], 'PC')).toEqual([
    { name: 'Shadow quality', choice: 'Low', n: 2, answered: 3 },
  ]);
});

test('consoles only show options they have', () => {
  expect(videoFor('Xbox').some((o) => o.key === 'shadow')).toBe(false);
  expect(videoFor('PC').some((o) => o.key === 'crucible120')).toBe(false);
});
