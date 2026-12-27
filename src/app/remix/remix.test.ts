import { Build } from 'app/community/types';
import { originalOf, realChanges, remixDraft } from './remix';

const build = {
  id: 'abc',
  title: 'A very long build name that fills every one of the sixty',
  version: '4.2',
  mode: 'PvP',
  classType: 1,
  tags: ['Solar'],
  summary: 's',
  howTo: 'h',
  video: 'https://youtu.be/x',
  loadout: { equipped: [{ hash: 1 }], mods: [2] },
  details: { 1: { perks: [3] } },
  up: 50,
  down: 2,
  fun: 9,
  comments: 7,
  myVote: 1,
  author: { id: '9', name: 'Someone#1234', creator: true },
  wins: ['Week 1'],
  featured: true,
  stats: { matches: 4 },
  beginner: { why: 'x' },
} as unknown as Build;

test('a remix is a draft of mine with a credit and nothing else of theirs', () => {
  const d = remixDraft(build, { id: '1', name: 'Me' }, 5);
  expect(d).toMatchObject({ id: 'draft-5', draft: true, version: '1.0', author: { id: '1' } });
  expect(d.title.length).toBeLessThanOrEqual(60);
  expect([d.up, d.down, d.fun, d.comments, d.myVote]).toEqual([0, 0, 0, 0, 0]);
  expect([d.video, d.wins, d.featured, d.stats, d.beginner, d.tested, d.top]).toEqual(
    Array(7).fill(undefined),
  );
  expect(d.remix).toMatchObject({ id: 'abc', version: '4.2', author: { id: '9' } });
  // They read the words before posting them
  expect(d.auto).toEqual(['howTo']);
});

test('the original can be compared, and other armor stats are not a real change', () => {
  const d = remixDraft(build, { id: '1', name: 'Me' });
  const remix = d.remix as Exclude<Build['remix'], { gone: true } | undefined>;
  expect(originalOf(remix, d)).toMatchObject({ title: d.title, loadout: build.loadout });
  expect(originalOf({ ...remix, was: undefined }, d)).toBeUndefined();
  const change = (label: string) => ({ label, out: [], in: [] });
  expect(realChanges([change('Armor stats'), change('Mods')]).map((c) => c.label)).toEqual([
    'Mods',
  ]);
});
