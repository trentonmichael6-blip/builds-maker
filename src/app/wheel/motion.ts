/**
 * How the wheel moves. Positions count slices: at 12 the pointer is in the middle of slice 12, and
 * at 12.5 it is on the peg between 12 and 13. The winner is already known when a path is made, so
 * all of this is only for show.
 */
export interface Path {
  from: number;
  /** Where it stops, up to 0.4 to either side of the winning slice's middle */
  to: number;
  /** How long until it stops, wind-up included */
  ms: number;
}

/** It pulls back a little first, like a hand would */
const WINDUP = 420;
const PULL = 0.42;
/** Then the slice locks to the middle */
export const LOCK = 260;
/** The part of the run spent speeding up */
const RAMP = 0.07;
const DRAG = 2.1;

/** Distance covered, 0 to 1, after a share u of the time: a short push, then a long slowdown. */
function covered(u: number) {
  const whole = RAMP / 2 + (1 - RAMP) / (DRAG + 1);
  if (u < RAMP) {
    const s = u / RAMP;
    return (RAMP * (s ** 3 - s ** 4 / 2)) / whole;
  }
  const w = (u - RAMP) / (1 - RAMP);
  return (RAMP / 2 + ((1 - RAMP) * (1 - (1 - w) ** (DRAG + 1))) / (DRAG + 1)) / whole;
}

const easeOut = (x: number) => 1 - (1 - x) ** 3;

export function position({ from, to, ms }: Path, t: number) {
  if (t <= 0) {
    return from;
  }
  if (t < WINDUP) {
    return from - PULL * easeOut(t / WINDUP);
  }
  if (t < ms) {
    const start = from - PULL;
    return start + (to - start) * covered((t - WINDUP) / (ms - WINDUP));
  }
  const middle = Math.round(to);
  return t < ms + LOCK ? to + (middle - to) * easeOut((t - ms) / LOCK) : middle;
}

/** Slices per second. */
export const speed = (path: Path, t: number) =>
  Math.max(0, (position(path, t + 8) - position(path, t - 8)) / 0.016);

/** When pegs pass the pointer between two moments, for the ticks. */
export function pegs(path: Path, start: number, end: number): number[] {
  const times: number[] = [];
  const last = position(path, end);
  for (let peg = Math.ceil(position(path, start) - 0.5) + 0.5; peg <= last; peg++) {
    let [a, b] = [start, end];
    for (let i = 0; i < 20; i++) {
      const mid = (a + b) / 2;
      if (position(path, mid) < peg) {
        a = mid;
      } else {
        b = mid;
      }
    }
    times.push(b);
  }
  return times;
}
