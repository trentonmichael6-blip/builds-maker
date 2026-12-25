import { Entries, chunk, findChanges, fingerprint, lostData, settle } from './merge';

const e = (o: Record<string, string>): Entries => new Map(Object.entries(o));
const sh = (o: Record<string, string>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fingerprint(v)]));

test('finds edits, additions and deletes', () => {
  const changes = findChanges(
    e({ 'score|a': '1', 'score|b': '3', 'score|d': '4' }),
    sh({ 'score|a': '1', 'score|b': '2', 'score|c': '9' }),
  );
  expect(changes).toEqual([
    { id: 'score|b', value: '3' },
    { id: 'score|d', value: '4' },
    { id: 'score|c', value: null },
  ]);
});

test('a wiped browser is not a mass delete', () => {
  const shadow = sh({ 'loadout|a': '1', 'loadout|b': '1', 'loadout|c': '1', 'score|a': '5' });
  expect(lostData(e({ 'score|a': '5' }), shadow)).toBe(true);
  expect(lostData(e({ 'loadout|a': '1' }), shadow)).toBe(false);
});

const base = { shadow: {}, pushed: [], first: false };

test('takes changes from another browser', () => {
  const now = e({ 'score|a': '1', 'score|b': '1' });
  const r = settle({
    ...base,
    sent: now,
    current: now,
    rows: [
      { id: 'score|a', value: '2' },
      { id: 'score|b', value: null },
    ],
  });
  expect(r.apply).toHaveLength(2);
  expect(r.shadow).toEqual(sh({ 'score|a': '2' }));
});

test('never overwrites something edited while syncing', () => {
  const r = settle({
    ...base,
    sent: e({ 'score|a': '1' }),
    current: e({ 'score|a': 'typing' }),
    rows: [{ id: 'score|a', value: '2' }],
  });
  expect(r.apply).toEqual([]);
  // The next sync sees the local edit as a change
  expect(findChanges(e({ 'score|a': 'typing' }), r.shadow)).toHaveLength(1);
});

test('a newer loadout survives joining, an older one is replaced', () => {
  const mine = (t: number) => e({ 'loadout|a': `{"lastUpdatedAt":${t}}` });
  const rows = [{ id: 'loadout|a', value: '{"lastUpdatedAt":5,"name":"saved"}' }];
  const join = (t: number) =>
    settle({ ...base, first: true, sent: mine(t), current: mine(t), rows }).apply.length;
  expect(join(9)).toBe(0);
  expect(join(1)).toBe(1);
});

test('big pushes are split', () => {
  const many = Array.from({ length: 650 }, (_, i) => ({ id: `tag|${i}`, value: 'x' }));
  expect(chunk(many).map((c) => c.length)).toEqual([300, 300, 50]);
  expect(chunk([])).toEqual([[]]);
});
