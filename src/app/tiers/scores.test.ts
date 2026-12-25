import { tierFor } from './scores';

test.each([
  [100, 'S'],
  [90, 'S'],
  [89, 'A'],
  [75, 'A'],
  [74, 'B'],
  [40, 'C'],
  [39, 'D'],
  [1, 'D'],
  [0, undefined],
])('a score of %i is tier %s', (score, tier) => {
  expect(tierFor(score)).toBe(tier);
});
