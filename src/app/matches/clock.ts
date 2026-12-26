/**
 * Bungie.net says when a match started by its own clock. A phone or PC that is a few minutes off
 * would put the first or last match of a session on the wrong side, so times come from the server's
 * clock when it can be reached.
 */
let offset = 0;

/** Learn how far off this device is. `sent` is when the question went out, by its own clock. */
export function learnClock(serverTime: unknown, sent: number, now = Date.now()) {
  if (typeof serverTime === 'number' && Number.isFinite(serverTime) && now - sent < 10_000) {
    const off = serverTime - (sent + now) / 2;
    // Less than this is only the trip there and back
    offset = Math.abs(off) > 2000 ? Math.round(off) : 0;
  }
}

/** The time now, by the server's clock. */
export const serverNow = () => Date.now() + offset;
