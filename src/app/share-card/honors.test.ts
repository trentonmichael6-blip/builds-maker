import { honors, markText, ordinal } from './honors';

test('says nothing for a build that was never in a challenge', () => {
  expect(honors({})).toEqual({});
  expect(markText(honors({}))).toEqual([]);
});

test('picks the best place and score', () => {
  const build = {
    top: [
      { place: 3, title: 'Week 1' },
      { place: 2, title: 'Week 2' },
    ],
    tested: [{ score: 7 }, { score: 8.5 }],
  };
  expect(honors(build)).toEqual({ place: 2, title: 'Week 2', score: 8.5 });
  expect(markText(honors(build))).toEqual(['2nd place', 'Tested: 8.5/10']);
});

test('takes one object as well as a list, and ignores odd values', () => {
  expect(honors({ top: { place: 1 }, tested: { score: 10 } })).toEqual({ place: 1, score: 10 });
  expect(honors({ top: [null, 'x', { place: 9 }], tested: { score: null } })).toEqual({});
  expect(honors({ top: true, tested: [{ score: '8' }] })).toEqual({});
});

test('counts', () => {
  expect([1, 2, 3, 4, 5].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '5th']);
});
