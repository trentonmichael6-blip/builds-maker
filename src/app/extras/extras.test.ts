import { quick } from './extras';

test('quick repeats count, slow ones do not', () => {
  const hit = quick(3, 1000);
  expect([hit(0), hit(900), hit(1100), hit(1200)]).toEqual([false, false, false, true]);
  // It starts over after that
  expect([hit(1300), hit(1400), hit(1500)]).toEqual([false, false, true]);
});
