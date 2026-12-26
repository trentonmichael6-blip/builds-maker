import { Build } from 'app/community/types';
import { VersionStats, historyOf } from './history';

const build = { version: '1.2', loadout: { equipped: [], mods: [] } } as unknown as Build;
const body = JSON.stringify({ title: 'x', loadout: { equipped: [] } });
const v = (version: string, created: number, o = {}) => ({
  id: version,
  version,
  note: '',
  created,
  body,
  ...o,
});
const stats = (version: string, latest?: number) =>
  ({ version, latest, matches: 3 }) as unknown as VersionStats;

test('matches go with their version, and versions with only matches are listed too', () => {
  const list = historyOf(
    build,
    [v('1.2', 50, { body: undefined }), v('1.1', 40), v('1.0', 20)],
    [stats('0.9', 10), stats('1.2', 60), stats('1.1', 45)],
  );
  expect(list.map((e) => [e.version, e.stats?.matches, Boolean(e.saved), e.current])).toEqual([
    ['1.2', 3, true, true],
    ['1.1', 3, true, undefined],
    ['1.0', undefined, true, undefined],
    ['0.9', 3, false, undefined],
  ]);
  expect(list[0].saved).toBe(build);
  expect(list[0].id).toBeUndefined();
});

test('a name used twice gets its matches once', () => {
  const list = historyOf(
    build,
    [v('1.2', 50), v('1.1', 40), v('1.2', 30, { id: '1.2\t30', earlier: true })],
    [stats('1.2')],
  );
  expect(list.map((e) => Boolean(e.stats))).toEqual([true, false, false]);
  expect(new Set(list.map((e) => e.key)).size).toBe(3);
});

test('a copy that can not be read counts as not saved', () => {
  const [, old] = historyOf(build, [v('1.2', 50), v('1.1', 40, { body: '{' })], []);
  expect(old.saved).toBeUndefined();
  expect(historyOf(build, [], [])).toEqual([]);
});
