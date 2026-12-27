import { Stats } from './client';
import { nextSlug, postName, postUrl, readTarget, shortName, slugRule } from './links';
import { pageKind, readTags } from './visit';
import { byWeek, top, weekStart } from './weeks';

const site = 'https://site.test/builds-maker/';
test.each([
  ['builds/ab12', 'builds/ab12'],
  ['/challenge/', 'challenge'],
  [`${site}builds/ab12?x=1#top`, 'builds/ab12'],
  [`${site}4611686018000000001/d2/challenge/ab12`, 'challenge/ab12'],
  [' wheel ', 'wheel'],
  ['guns/ace-of-spades-1', 'guns/ace-of-spades-1'],
  ['https://example.com/builds/ab12', undefined],
  ['//example.com', undefined],
  ['builds/../settings', undefined],
  ['javascript:alert(1)', undefined],
  ['settings', undefined],
  ['', undefined],
])('reads the page in %s', (typed, target) => {
  expect(readTarget(typed, site)).toBe(target);
});

test('suggests the next episode', () => {
  expect(nextSlug([])).toBe('ep1');
  expect(nextSlug(['ep9', 'ep11', 'short40', 'ep2'])).toBe('ep12');
  expect(slugRule.test(nextSlug(['ep99']))).toBe(true);
});

test('leaves the number off a name', () => {
  expect(shortName('Some Name#1234')).toBe('Some Name');
  expect(shortName('Name')).toBe('Name');
});

test('names a post after what it is', () => {
  expect(postName('Cayde tribute!', 'tiktok', [])).toBe('cayde-tribute-tiktok');
  expect(postName('Cayde tribute!', 'tiktok', ['cayde-tribute-tiktok'])).toBe(
    'cayde-tribute-tiktok-2',
  );
  expect(postName('日本', 'x', [])).toBe('x');
  const long = postName('a'.repeat(25) + ' b'.repeat(40), 'discord', []);
  expect(long).toMatch(/^[a-z\d][a-z\d-]{0,39}$/);
});

test('makes tagged links, and builds use the page with a picture', () => {
  const post = { name: 'clip-shorts', source: 'shorts', target: 'wheel' };
  expect(postUrl(post, site, 'https://api.test')).toBe(
    `${site}wheel?utm_source=youtube&utm_medium=shorts&utm_campaign=clip-shorts`,
  );
  const build = { ...post, target: 'builds/ab12' };
  expect(postUrl(build, site, 'https://api.test')).toMatch(/^https:\/\/api\.test\/b\/ab12\?utm_/);
  expect(postUrl(build, site, '')).toContain(`${site}builds/ab12?utm_`);
});

test('takes only the tags off an address', () => {
  expect(readTags(`${site}guns?q=a&utm_source=x&utm_campaign=c&utm_id=9#top`)).toEqual({
    tags: { source: 'x', medium: undefined, campaign: 'c' },
    tagged: true,
    clean: '/builds-maker/guns?q=a#top',
  });
  expect(readTags(`${site}guns?q=a`).tagged).toBe(false);
});

test.each([
  ['/', 'builds'],
  ['/builds', 'builds'],
  ['/4611686018000000001/d2/builds/ab12', 'build'],
  ['/guns/ace-1', 'gun'],
  ['/challenge/c1', 'results'],
  ['/creators/12', 'creators'],
])('%s is a %s page', (path, kind) => {
  expect(pageKind(path)).toBe(kind);
});

test('adds up weeks', () => {
  const week = 2972;
  const stats: Stats = {
    week,
    weeks: 12,
    counts: [
      { kind: 'open', key: 'x', week, n: 2 },
      { kind: 'open', key: 'direct', week, n: 5 },
      { kind: 'open', key: 'x', week: week - 2, n: 9 },
      { kind: 'youtube', key: 'subscribe', week, n: 1 },
      { kind: 'youtube', key: 'abc', week, n: 4 },
    ],
    signups: [{ week: week - 1, n: 3 }],
    posted: [],
    builds: [],
    videos: [],
    links: [],
    posts: [],
    since: null,
  };
  const rows = byWeek(stats);
  expect(rows.map((r) => [r.visits, r.clicks, r.subscribe, r.signups])).toEqual([
    [7, 4, 1, 0],
    [0, 0, 0, 3],
    [9, 0, 0, 0],
  ]);
  expect(byWeek({ ...stats, counts: [], signups: [] })).toHaveLength(1);
  expect(top(stats, 'open')[0]).toEqual({ key: 'x', n: 11 });
  expect(top(stats, 'open', week)[0]).toEqual({ key: 'direct', n: 5 });
  expect(new Date((week * 7 - 3) * 86_400_000).getUTCDay()).toBe(1);
  expect(weekStart(0)).toBe('Dec 29');
});
