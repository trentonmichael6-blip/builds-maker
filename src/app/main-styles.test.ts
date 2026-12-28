import { readFileSync } from 'node:fs';

test('phone sizes come after the desktop ones, so they win', () => {
  const css = readFileSync('src/app/main.scss', 'utf8');
  expect(css.indexOf('--tap: 44px')).toBeGreaterThan(css.indexOf('--tap: 40px'));
  expect(css.indexOf('--text: 16px')).toBeGreaterThan(css.indexOf('--text: 14px'));
});
