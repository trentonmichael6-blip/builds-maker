import { LENGTH_SPOT, keepIn, startSpot } from './draw';
import { solidBox } from './face';
import { readSettings } from './settings';
import { fitWords, sizeText, splitWords, startHot, startTitle } from './words';

const measure = (s: string) => [...s].length * 50;
const fit = (title: string, w: number, h: number, o = {}) =>
  fitWords(measure, splitWords(title, [], true), w, h, { lineHeight: 1, ...o });
const read = (f: { lines: { text: string }[][] }) =>
  f.lines.map((l) => l.map((w) => w.text).join(' '));

test('a short name gets more words, a long one stays', () => {
  expect(startTitle('Daybreak', 1, false)).toBe('Daybreak Hunter Build');
  expect(startTitle('Daybreak', 3, true)).toBe('Daybreak Dream Build');
  expect(startTitle('Hunter  build', 1, false)).toBe('Hunter build');
  expect(startTitle('Slide and Pray', 1, false)).toBe('Slide and Pray');
  expect(startHot('Daybreak')).toEqual([0]);
  expect(startHot('Slide and Pray')).toEqual([]);
});

test('words split so they are as big as they can be', () => {
  const f = fit('Daybreak Hunter Build', 640, 480);
  expect(read(f)).toEqual(['DAYBREAK', 'HUNTER', 'BUILD']);
  expect(f.size).toBe(160);
  expect(read(fit('a b', 1200, 200))).toEqual(['A B']);
});

test('they never leave the space, whatever the title is', () => {
  const titles = [
    'x',
    'W'.repeat(60),
    'one two three four five six seven eight nine ten eleven twelve',
    '\u{1F525} fire \u{1F525}\u{1F525} build \u{2764}\u{FE0F}',
    'Supercalifragilistic is a very long word',
  ];
  for (const title of titles) {
    for (const [w, h, maxLines] of [
      [690, 480, 4],
      [1192, 268, 2],
      [560, 420, 4],
    ]) {
      const f = fit(title, w, h, { maxLines });
      expect(f.lines.flat()).toHaveLength(title.split(' ').length);
      expect(f.lines.length).toBeLessThanOrEqual(maxLines);
      expect(f.lines.length * f.size).toBeLessThanOrEqual(h);
      for (const l of read(f)) {
        expect((measure(l) * f.size) / 100).toBeLessThanOrEqual(w);
      }
    }
  }
  expect(fit('   ', 500, 500)).toEqual({ lines: [], size: 0 });
});

test('a face starts clear of the video length and can not get lost', () => {
  for (const layout of ['side', 'top', 'panel'] as const) {
    for (const right of [true, false]) {
      const s = startSpot({ layout, right });
      // The middle of it, since a shoulder may be under the length
      expect(s.x + s.h * 0.36).toBeLessThanOrEqual(LENGTH_SPOT.x + 30);
      expect(keepIn(s, 0.72)).toEqual(s);
    }
  }
  const far = keepIn({ x: 99999, y: -99999, h: 5 }, 1);
  expect(far.h).toBe(120);
  expect(far.x - 60).toBeLessThan(1280);
  expect(far.y + 60).toBeGreaterThan(0);
});

test('finds the part of a picture that is not see-through', () => {
  const data = new Uint8ClampedArray(4 * 4 * 4);
  data[(1 * 4 + 2) * 4 + 3] = 255;
  data[(3 * 4 + 1) * 4 + 3] = 255;
  expect(solidBox(data, 4, 4)).toEqual([1, 1, 3, 4]);
  expect(solidBox(new Uint8ClampedArray(64), 4, 4)).toBeUndefined();
});

test('saved settings can be garbage', () => {
  const normal = readSettings(undefined);
  for (const bad of [null, 5, 'x', [], { layout: 4, right: 'yes', spots: 3, hot: 'url(x)' }]) {
    expect(readSettings(bad)).toEqual(normal);
  }
  const spots = { 'side-left': { x: 1, y: 2, h: 3 }, a: null, b: { x: 'q' } };
  expect(readSettings({ layout: 'panel', right: true, spots })).toMatchObject({
    layout: 'panel',
    right: true,
    spots: { 'side-left': { x: 1, y: 2, h: 3 } },
  });
  expect(Object.keys(readSettings({ spots }).spots)).toEqual(['side-left']);
});

test('sizes in words', () => {
  expect(sizeText(1_840_000)).toBe('1.8 MB');
  expect(sizeText(214_500)).toBe('215 KB');
});
