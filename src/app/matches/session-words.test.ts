import { learnClock, serverNow } from './clock';
import { caution, clock, lasted } from './session-words';

test('clock and length', () => {
  expect(clock(-5)).toBe('00:00');
  expect(clock(65_000)).toBe('01:05');
  expect(clock(3_849_000)).toBe('1:04:09');
  expect(lasted(0)).toBe('1 min');
  expect(lasted(60 * 60_000)).toBe('1 h');
  expect(lasted(80 * 60_000)).toBe('1 h 20 min');
});

test('never sells a few matches as proof', () => {
  expect(caution(1)).toBe('Only 1 match. Too few to prove anything.');
  expect(caution(9)).toContain('Too few');
  expect(caution(30)).toContain('can still change');
});

test('uses the server clock only when this one is clearly off', () => {
  const now = Date.now();
  const off = () => Math.round((serverNow() - Date.now()) / 1000);
  learnClock(now + 300_000, now - 100, now + 100);
  expect(off()).toBe(300);
  // A bad answer, or one that took too long, changes nothing
  learnClock('x', now, now);
  learnClock(now, now - 60_000, now);
  expect(off()).toBe(300);
  learnClock(now + 500, now, now);
  expect(off()).toBe(0);
});
