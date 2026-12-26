/** Four random bytes from the browser's own secure source. */
const secure = () => window.crypto.getRandomValues(new Uint32Array(1))[0];

/**
 * A fair whole number from 0 up to, not including, n. Undefined when there is nothing to pick.
 * 2^32 doesn't divide evenly by most n, so the leftovers at the top are thrown away and drawn
 * again. Without that, the first few would come up a little more often.
 */
export function pick(n: number, random: () => number = secure): number | undefined {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) {
    return undefined;
  }
  const limit = 2 ** 32 - (2 ** 32 % n);
  let x;
  do {
    x = random();
  } while (x >= limit);
  return x % n;
}

/** The same things in a fair random order. */
export function shuffle<T>(list: readonly T[], random?: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = pick(i + 1, random)!;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
