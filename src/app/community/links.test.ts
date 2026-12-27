import { decodeShareUrl } from 'app/loadout/loadout-share/loadout-import';
import { dimLink, videoCredit } from './links';
import { Build } from './types';

const loadout = {
  equipped: [{ hash: 767170345, socketOverrides: { 1: 5 } }],
  mods: [2623485440],
  exoticArmorHash: 123,
};
const build = {
  id: 'abc',
  title: 'Daybreak & "Friends"',
  version: '4.2',
  classType: 1,
  summary: 'Slide #1?',
  author: { id: '1', name: 'Some#One#4321' },
  loadout,
} as unknown as Build;

test('DIM can read the link it gets', () => {
  const read = decodeShareUrl(dimLink(build, loadout, 'Daybreak 4.2'));
  expect(read?.tag).toBe('urlLoadout');
  const { loadout: got } = read as Extract<typeof read, { tag: 'urlLoadout' }>;
  expect(got).toMatchObject({ name: 'Daybreak 4.2', classType: 1 });
  expect(got.items.map((i) => i.hash)).toEqual([767170345]);
  expect(got.parameters?.mods).toEqual([2623485440]);
});

test('the credit line names the build and leaves off the Bungie number', () => {
  expect(videoCredit(build)).toMatch(/^Build: Daybreak & "Friends" 4\.2 by Some#One, http.*abc$/);
});
