import { TestedBuild, TestedWeek } from 'app/tested/client';
import {
  chapterProblems,
  chapters,
  clean,
  clock,
  credits,
  description,
  readClock,
  titleIdeas,
  wholeText,
} from './text';

const site = 'https://example.com/b/';
const build = (n: number, o: Partial<TestedBuild> = {}): TestedBuild => ({
  build: { id: `b${n}`, title: `Build ${n}`, version: '1.0', classType: 1, mode: 'PvP' },
  author: { id: `u${n}`, name: `Person ${n}` },
  place: n,
  pick: false,
  score: null,
  verdict: '',
  start: null,
  matches: null,
  wins: null,
  k: null,
  d: null,
  a: null,
  ...o,
});
const week = (builds: TestedBuild[], name = 'Sunshot', o = {}): TestedWeek => ({
  challenge: {
    id: 'c1',
    title: `The ${name}`,
    rules: '',
    items: [{ name, hashes: [1] }],
    twists: [],
    starts: 0,
    ends: 1,
    ...o,
  },
  video: '',
  title: '',
  notes: '',
  builds,
});
const some = (n: number, o: (i: number) => Partial<TestedBuild> = () => ({})) =>
  Array.from({ length: n }, (_, i) => build(i + 1, o(i + 1)));

test('writes and reads times', () => {
  expect([0, 65, 600, 3723].map(clock)).toEqual(['0:00', '1:05', '10:00', '1:02:03']);
  expect(['1:05', '1:02:03', '45', ' 0:00 ', '75:10'].map(readClock)).toEqual([
    65, 3723, 45, 0, 4510,
  ]);
  for (const bad of ['', 'x', '1:75', '1:75:00', '-5', '1:2:3:4']) {
    expect(readClock(bad)).toBeUndefined();
  }
});

test('titles are true for 0 to 5 builds', () => {
  expect(titleIdeas(week([]))).toEqual([]);
  expect(titleIdeas(week(some(1)))).toEqual([
    'I Tested Your Sunshot Build',
    'Is This the Sunshot Build to Run?',
    'One Sunshot Build, Put to the Test',
  ]);
  for (const n of [2, 3, 4, 5]) {
    const ideas = titleIdeas(week(some(n)));
    expect(ideas).toHaveLength(3);
    expect(ideas[0]).toBe(`I Tested Your Top ${n} Sunshot Builds`);
  }
  // Not "your top 5" when he picked some himself, and a score only when every build has one
  const picked = [...some(3), build(4, { pick: true, place: null })];
  expect(titleIdeas(week(picked))[0]).toBe('I Tested 4 Sunshot Builds');
  expect(titleIdeas(week(some(5, (i) => ({ score: i + 4.5 }))))[2]).toBe(
    'The Best Sunshot Build Scored 9.5 out of 10',
  );
  expect(titleIdeas(week(some(5, (i) => ({ score: i === 1 ? null : 9 })))).join()).not.toContain(
    'Scored',
  );
});

test('titles stay under 70 characters and never cut an emoji in half', () => {
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
  for (const name of ['A Very Long Exotic Name '.repeat(6), family.repeat(20)]) {
    for (const n of [1, 5]) {
      for (const t of titleIdeas(week(some(n), name))) {
        expect(t.length).toBeLessThan(70);
        expect(t).toContain('…');
        expect(t.replaceAll(family, '')).not.toMatch(/[\u200D\uD800-\uDFFF]/);
      }
    }
  }
});

test('the description has the builds, links and rules', () => {
  const d = description(
    week([...some(2), build(3, { pick: true, place: null })], 'Sunshot', {
      rules: 'Keep it <fun>',
      twists: ['noExoticArmor'],
    }),
    { site, slug: 'ep12' },
  );
  expect(d).toContain('I tested 3 Sunshot builds: the 2 you voted for, and one I picked.');
  expect(d).toContain('Rules: No exotic armor. Keep it fun');
  expect(d).toContain('#1: Build 1 1.0 by Person 1\nhttps://example.com/b/builds/b1');
  expect(d).toContain('My pick: Build 3 1.0 by Person 3');
  expect(d).toContain('https://example.com/b/ep12');
  expect(d).toContain('https://example.com/b/challenge');
  expect(d).not.toMatch(/[<>]/);
});

test('the description works with no short link and no builds', () => {
  const d = description(week([]), { site });
  expect(d).toContain('https://example.com/b/challenge/c1');
  expect(d).not.toContain('THE BUILDS');
  expect(description(week(some(5)), { site })).toContain('I tested the top 5.');
  expect(description(week(some(1)), { site })).toContain('and I tested it.');
});

test('credits each person once and leaves out the owner', () => {
  const same = some(3, (i) => (i === 2 ? { author: { id: 'u1', name: 'Person 1' } } : {}));
  expect(credits(week(same), { site })).toBe(
    'Builds by Person 1, Person 3. Thanks to everyone who voted.',
  );
  expect(credits(week(same), { site, owner: 'u3' })).toContain('by Person 1.');
  expect(credits(week([]), { site })).toBe('');
  // Nobody voted for his own picks
  expect(credits(week(some(1, () => ({ pick: true, place: null }))), { site })).toBe(
    'Builds by Person 1.',
  );
});

test('chapters go in time order, start with an intro and skip missing times', () => {
  const times = [3700, 60, null, 400, 200];
  const text = chapters(week(some(5, (i) => ({ start: times[i - 1] }))));
  expect(text.split('\n')).toEqual([
    '0:00 Intro',
    '1:00 Build 2 1.0 by Person 2',
    '3:20 Build 5 1.0 by Person 5',
    '6:40 Build 4 1.0 by Person 4',
    '1:01:40 Build 1 1.0 by Person 1',
  ]);
  expect(chapterProblems(text)).toEqual([]);
  expect(chapters(week(some(5)))).toBe('');
  // No intro when a build starts the video
  expect(chapters(week(some(2, (i) => ({ start: (i - 1) * 30 }))))).toMatch(/^0:00 Build 1/);
});

test('explains what is wrong with chapters', () => {
  expect(chapterProblems('')).toHaveLength(1);
  expect(chapterProblems('0:00 Intro\n1:00 A')[0]).toContain('at least 3');
  expect(chapterProblems('0:05 A\n1:00 B\n2:00 C')[0]).toContain('0:00');
  expect(chapterProblems('0:00 Intro\n1:00 A\n1:00 B')[0]).toContain('A is only 0 seconds');
  expect(chapterProblems('0:00 Intro\n0:04 A\n1:00 B')[0]).toContain('Intro is only 4');
  expect(chapterProblems('0:00 Intro\n2:00 A\n1:00 B')[0]).toContain('out of order');
});

test('puts the blocks together', () => {
  expect(wholeText(['a ', '', ' <b>'])).toBe('a\n\nb');
  expect(clean('1 < 2 > 0 \u{1F525}')).toBe('1  2  0 \u{1F525}');
});
