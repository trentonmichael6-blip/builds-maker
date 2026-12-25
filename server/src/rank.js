/** Reddit-style "hot": votes matter, but newer builds get a head start. */
export function hot(up, down, createdMs) {
  const score = up - down;
  const order = Math.log10(Math.max(Math.abs(score), 1));
  return Math.sign(score) * order + createdMs / 1000 / 45000;
}

/**
 * Lower bound of the Wilson score interval. A build with 40 of 42 upvotes ranks
 * above one with a single upvote, which a plain percentage gets wrong.
 */
export function best(up, down) {
  const n = up + down;
  if (!n) {
    return 0;
  }
  const z = 1.96;
  const p = up / n;
  return (
    (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  );
}
