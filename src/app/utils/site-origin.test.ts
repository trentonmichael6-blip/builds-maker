import { siteOrigin } from './site-origin';

test('public links use HTTPS and local development retains its port and protocol', () => {
  expect(siteOrigin('http://builds.test')).toBe('https://builds.test');
  expect(siteOrigin('https://builds.test')).toBe('https://builds.test');
  expect(siteOrigin('http://localhost:8444')).toBe('http://localhost:8444');
  expect(siteOrigin('http://127.0.0.1:8444')).toBe('http://127.0.0.1:8444');
});
