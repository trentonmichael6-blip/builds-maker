import { answerFor } from './consent';

const said = (yes: unknown, at: unknown) => ({ youtube: { yes, at } });
const day = 86_400_000;
const start = Date.UTC(2026, 11, 26);

test('no answer means no', () => {
  for (const saved of [null, undefined, '', 5, [], {}, { youtube: true }, { youtube: null }]) {
    expect(answerFor(saved, 'youtube', start)).toBeUndefined();
  }
  expect(answerFor(said('yes', start), 'youtube', start)).toBeUndefined();
  expect(answerFor(said(true, 'x'), 'youtube', start)).toBeUndefined();
  expect(answerFor(said(true, NaN), 'youtube', start)).toBeUndefined();
  expect(answerFor(said(true, -1e20), 'youtube', start)).toBeUndefined();
  // Made with a wrong clock, or by hand, to last longer than it should
  expect(answerFor(said(true, start + day), 'youtube', start)).toBeUndefined();
});

test('a yes and a no both last 6 months', () => {
  for (const yes of [true, false]) {
    const saved = said(yes, start);
    expect(answerFor(saved, 'youtube', start)?.yes).toBe(yes);
    expect(answerFor(saved, 'youtube', start + 180 * day)?.yes).toBe(yes);
    expect(answerFor(saved, 'youtube', start + 184 * day)).toBeUndefined();
  }
});

test('something new has to be asked about, even after a yes to YouTube', () => {
  expect(answerFor(said(true, start), 'something-new' as 'youtube', start)).toBeUndefined();
});
