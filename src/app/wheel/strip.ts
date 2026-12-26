/** Item k of a list that repeats forever in both directions. */
export const endlessly = <T>(list: readonly T[], k: number): T | undefined =>
  list[((k % list.length) + list.length) % list.length];

/** The place closest to `near` where the wheel has the winner under the pointer. */
export function stopFor(
  order: readonly (string | number)[],
  winner: string | number,
  near: number,
) {
  const n = order.length;
  const at = order.indexOf(winner);
  if (at < 0) {
    return near;
  }
  return at + n * Math.round((near - at) / n);
}
