import { Sharpness } from './sharpness';

const run = (s: Sharpness, n: number, ms: () => number) => {
  for (let i = 0; i < n; i++) {
    s.frame(ms());
  }
  return s.value;
};

test('a fast device stays sharp, hiccups included', () => {
  let i = 0;
  expect(run(new Sharpness(), 300, () => (++i % 20 ? 7 : 90))).toBe(1);
});

test('a slow device gets softer until it keeps up', () => {
  const s = new Sharpness();
  // The time a frame takes goes down with the number of pixels
  expect(run(s, 400, () => 45 * s.value ** 2)).toBeCloseTo(0.72);
});

test('when softer does not help, it goes back to sharp and stays there', () => {
  const s = new Sharpness();
  expect(run(s, 30, () => 34.6)).toBeCloseTo(0.72);
  expect(run(s, 300, () => 34.6)).toBe(1);
});
