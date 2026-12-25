import { communityTier, confidence } from './community-ranks';

test('needs enough votes before ranking', () => {
  expect(communityTier(4, 0)).toBeUndefined();
  expect(communityTier(5, 0)).toBe('B');
  expect(communityTier(0, 5)).toBe('D');
});

test('more votes at the same share rank higher', () => {
  expect(confidence(40, 2)).toBeGreaterThan(confidence(5, 0));
  expect(communityTier(40, 2)).toBe('S');
  expect(communityTier(20, 20)).toBe('C');
});
