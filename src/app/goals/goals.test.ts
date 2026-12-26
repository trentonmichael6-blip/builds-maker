import { Goal, advance, closest, duration, fraction, gained, minutesLeft, whereTo } from './goals';

const goal = (now: number, id = 'q:1'): Goal => ({
  id,
  kind: 'Quest',
  name: 'A Good Match',
  icon: '',
  steps: [{ id: 5, text: 'Auto Rifle Guardian Defeats', now, goal: 100 }],
});
const MIN = 60_000;

test('counts from where the session started and says how long is left', () => {
  const { session } = advance(null, [goal(10)], 0);
  const g = goal(30);
  const later = advance(session, [g], 20 * MIN);
  expect(gained(later.session, g, g.steps[0])).toBe(20);
  expect(minutesLeft(later.session, g, g.steps[0], 20 * MIN)).toBe(70);
  expect(later.finished).toEqual([]);
});

test('says nothing about speed too early', () => {
  const { session } = advance(null, [goal(10)], 0);
  const g = goal(12);
  expect(minutesLeft(session, g, g.steps[0], 20 * MIN)).toBeUndefined();
  const h = goal(20);
  expect(minutesLeft(session, h, h.steps[0], 2 * MIN)).toBeUndefined();
});

test('a finished step is noticed once', () => {
  const a = advance(null, [goal(99)], 0);
  const b = advance(a.session, [goal(100)], MIN);
  expect(b.finished).toHaveLength(1);
  expect(advance(b.session, [goal(100)], 2 * MIN).finished).toHaveLength(0);
  // Already done when the page was first opened
  expect(advance(null, [goal(100)], 0).finished).toHaveLength(0);
});

test('a long break or a reset quest starts over', () => {
  const a = advance(null, [goal(10)], 0).session;
  expect(advance(a, [goal(50)], 4 * 60 * MIN).session.base['q:1|5']).toBe(50);
  expect(advance(a, [goal(2)], MIN).session.base['q:1|5']).toBe(2);
});

test('knows where a step can be done', () => {
  expect(whereTo('Auto Rifle Combatant Multikills')).toMatch(/can't be done in Crucible/);
  expect(whereTo('Auto Rifle Guardian Defeats')).toMatch(/Crucible/);
  expect(whereTo('Defeated Guardians')).toMatch(/Crucible/);
  expect(whereTo('Points Earned')).toBeUndefined();
});

test('order and time', () => {
  expect(fraction(goal(50))).toBe(0.5);
  expect(closest([goal(5, 'a'), goal(80, 'b'), goal(100, 'c')]).map((g) => g.id)).toEqual([
    'b',
    'a',
  ]);
  expect(duration(45)).toBe('45 min');
  expect(duration(120)).toBe('2 h');
  expect(duration(135)).toBe('2 h 15 min');
});
