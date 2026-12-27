import type { ProfileIndexedDBState } from './basic-actions';
import { mergeSaved } from './two-tabs';

const saved = (loadouts: object, tags: object = {}, settings: object = {}) =>
  ({
    settings,
    profiles: { me: { profileLastLoaded: 0, loadouts, tags, triumphs: [] } },
    itemHashTags: {},
    searches: { 1: [], 2: [] },
    updateQueue: [],
    globalSettings: {},
  }) as unknown as ProfileIndexedDBState;

test('a loadout saved in one tab and a tag in another both stay', () => {
  const out = mergeSaved(saved({}), saved({}, { gun: 'keep' }), saved({ a: 1 }));
  expect(out).toEqual(saved({ a: 1 }, { gun: 'keep' }));
});

test('a delete in either tab is a delete', () => {
  const base = saved({ a: 1, b: 2, c: 3 });
  const out = mergeSaved(base, saved({ a: 1, c: 3 }), saved({ b: 2, c: 3 }));
  expect(out.profiles.me.loadouts).toEqual({ c: 3 });
});

test('a setting put back to normal elsewhere goes back here, and mine stays', () => {
  const base = saved({}, {}, { theme: 'x', size: 60 });
  const out = mergeSaved(
    base,
    saved({}, {}, { theme: 'x', size: 70 }),
    saved({}, {}, { size: 60 }),
  );
  expect(out.settings).toEqual({ size: 70 });
});

test('nothing changed here means take theirs', () => {
  const base = saved({ a: 1 });
  expect(mergeSaved(base, base, saved({ a: 2, b: 1 }))).toEqual(saved({ a: 2, b: 1 }));
});
