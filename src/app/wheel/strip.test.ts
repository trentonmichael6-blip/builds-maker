import { endlessly, stopFor } from './strip';

const order = ['a', 'b', 'c', 'd', 'e'];

test('a short list goes around in order, both ways', () => {
  expect([-1, 0, 4, 5, 12].map((k) => endlessly(order, k))).toEqual(['e', 'a', 'e', 'a', 'c']);
  expect(endlessly([], 3)).toBeUndefined();
});

test('the wheel always stops on the winner, close to where it was going', () => {
  for (const winner of order) {
    for (const near of [-7, 0, 1, 48, 50, 103]) {
      const stop = stopFor(order, winner, near);
      expect(endlessly(order, stop)).toBe(winner);
      expect(Math.abs(stop - near)).toBeLessThanOrEqual(order.length / 2);
    }
  }
  expect(stopFor(['only'], 'only', 48)).toBe(48);
});
