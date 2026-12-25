import { fit, wrap } from './draw-card';

const measure = (s: string) => s.length;

test('cuts text that is too long', () => {
  expect(fit(measure, 'Bygones', 10)).toBe('Bygones');
  expect(fit(measure, 'Triumphal Anthem', 10)).toBe('Triumphal…');
});

test('wraps onto lines and cuts the last one', () => {
  expect(wrap(measure, 'one two three', 7, 2)).toEqual(['one two', 'three']);
  expect(wrap(measure, 'one two three four five', 7, 2)).toEqual(['one two', 'three…']);
  expect(wrap(measure, '', 7, 2)).toEqual([]);
});
