import { isFirstVisit, notFirstAnymore } from './first-visit';

const day = (n: number) => new Date(2026, 11, n, 12);

beforeEach(() => localStorage.clear());

test('the first day, and not after that', () => {
  expect(isFirstVisit(day(1))).toBe(true);
  expect(isFirstVisit(day(1))).toBe(true);
  expect(isFirstVisit(day(2))).toBe(false);
  expect(isFirstVisit(day(3))).toBe(false);
});

test('signing in ends it, also on the same day', () => {
  expect(isFirstVisit(day(1))).toBe(true);
  notFirstAnymore();
  expect(isFirstVisit(day(1))).toBe(false);
  localStorage.clear();
  localStorage.setItem('dim-last-membership-id', '1');
  expect(isFirstVisit(day(1))).toBe(false);
});

test('garbage and a blocked browser', () => {
  localStorage.setItem('bm-first-day', '{"x":[');
  expect(isFirstVisit(day(1))).toBe(false);
  const real = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('blocked');
    },
  });
  try {
    expect(isFirstVisit(day(1))).toBe(true);
    expect(notFirstAnymore).not.toThrow();
  } finally {
    Object.defineProperty(window, 'localStorage', real);
  }
});
