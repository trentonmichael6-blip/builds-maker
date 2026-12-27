import { Build } from 'app/community/types';
import { expansionKeys } from './expansions';
import { guides, stale } from './guides';
import { closest, fitting, readAnswers, starter } from './pick';
import { meaningOf, split } from './words';

const build = (
  id: string,
  o: Partial<Build> & { needs?: string[]; free?: boolean; hashes?: number[] },
) =>
  ({
    id,
    classType: 1,
    mode: 'PvE',
    up: 0,
    down: 0,
    loadout: { equipped: (o.hashes ?? [1, 2]).map((hash) => ({ hash })), mods: [] },
    beginner: { why: 'x', needs: o.needs ?? [], free: o.free ?? false, swaps: {} },
    ...o,
  }) as unknown as Build;

test('reads the answers from the address', () => {
  const of = (q: string) => readAnswers(new URLSearchParams(q));
  expect(of('class=hunter&likes=solo&own=none')).toEqual({ classType: 1, likes: 'solo', own: [] });
  expect(of('own=lightfall,nonsense').own).toEqual(['lightfall']);
  expect(of('class=wizard&likes=x')).toEqual({});
});

test('a starter build never needs something they do not own', () => {
  const list = [
    build('paid', { needs: ['lightfall'], up: 99 }),
    build('pvp', { mode: 'PvP', up: 50 }),
    build('titan', { classType: 0, up: 50 }),
    build('free', { free: true, up: 1 }),
    build('plain', { up: 30 }),
    build('normal', { beginner: undefined, up: 500 }),
  ];
  const ask = { classType: 1, likes: 'solo', own: [] } as const;
  expect(starter(list, { ...ask, own: [] })?.id).toBe('free');
  expect(starter(list.slice(0, 3), { ...ask, own: [] })).toBeUndefined();
  expect(starter(list.slice(0, 3), { ...ask, own: ['lightfall'] })?.id).toBe('paid');
  expect(starter(list, { ...ask, likes: 'pvp', own: [] })?.id).toBe('pvp');
  expect(starter([], { ...ask, own: [] })).toBeUndefined();
});

test('finds the closest build without what is missing', () => {
  const me = build('me', { hashes: [1, 2, 3] });
  const list = [
    me,
    build('same gun', { hashes: [1, 9] }),
    build('near', { hashes: [2, 3, 8] }),
    build('far', { hashes: [7] }),
    build('needs more', { hashes: [2, 3], needs: ['renegades'] }),
  ];
  expect(closest(me, list, new Set([1]))?.id).toBe('near');
  expect(closest(me, list, new Set([1, 2, 7, 8]))).toBeUndefined();
});

test('only offers a video that is about it', () => {
  const a = { classType: 1, likes: 'solo', own: [] } as const;
  const v = (title: string) => ({ title });
  expect(
    fitting([v('CAYDE-6, the last stand | Destiny 2 Cinematic Tribute')], { ...a, own: [] }),
  ).toBeUndefined();
  expect(fitting([v('Hunter PvP build')], { ...a, own: [] })).toBeUndefined();
  expect(fitting([v('Hunter build for everyone')], { ...a, own: [] })?.title).toContain('Hunter');
  expect(fitting([v('Destiny 2 beginner tips')], { ...a, own: [] })?.title).toContain('beginner');
});

test('marks Destiny words once, and leaves ordinary English alone', () => {
  const words = (text: string) =>
    split(text).flatMap((p) => (typeof p === 'string' ? [] : [p.text]));
  expect(words('Get Radiant, then Scorch them. Radiant again.')).toEqual(['Radiant', 'Scorch']);
  expect(words('A slow, heavy, primary reason to add this')).toEqual([]);
  expect(words('Woven Mail and mods, in PvP')).toEqual(['Woven Mail', 'mods', 'PvP']);
  expect(words('Arcstrider modern peekaboo')).toEqual([]);
  expect(
    split('Void')
      .map((p) => (typeof p === 'string' ? p : p.text))
      .join(''),
  ).toBe('Void');
  const text = 'Freeze with Stasis, then Shatter.';
  expect(
    split(text)
      .map((p) => (typeof p === 'string' ? p : p.text))
      .join(''),
  ).toBe(text);
  expect(meaningOf('orbs of power')?.word).toBe('Orb of Power');
});

test('guides are dated, short and checked against Bungie', () => {
  expect(guides.map((g) => g.id)).toEqual(
    expect.arrayContaining([
      'classes',
      'subclasses',
      'stats',
      'mods',
      'armor-sets',
      'exotics',
      'ammo',
      'pve-pvp',
      'first-week',
    ]),
  );
  expect(new Set(guides.map((g) => g.title)).size).toBe(guides.length);
  for (const g of guides) {
    expect(g.updated).toMatch(/^20\d\d-\d\d-\d\d$/);
    expect(g.description.length).toBeLessThan(160);
    expect(g.sources.length).toBeGreaterThan(0);
    for (const [, url] of g.sources) {
      expect(url).toMatch(/^https:\/\/help\.bungie\.net\//);
    }
  }
});

test('a change in the game marks the guides about it', () => {
  expect(stale({})).toEqual([]);
  expect(stale({ stats: 'something else' }).map((g) => g.id)).toEqual([
    'stats',
    'mods',
    'armor-sets',
  ]);
});

test('knows every expansion the server knows', () => {
  expect(expansionKeys).toContain('final-shape');
});
