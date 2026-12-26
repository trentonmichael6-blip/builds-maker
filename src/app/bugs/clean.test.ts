import { cleanPage, cleanText } from './clean';

const typed = [
  'Write to me.now+x@mail.example.com please',
  'Call +1 (555) 010-9999 or 192.168.10.12',
  'I am Some_One#1234 on 4611686018000000001, token: abc',
  'at https://site.test/x/123456/d2/today?code=1#a, key eyJhbGciOiJIUzI1NiJ9abc.eyJzdWIiOiIx.x9',
  '1920x1080, 0.6.0, 12 of 100, \u202eالصفحة فارغة 🔥',
  '/4611686018000000001/d2/inventory?x=1#y',
  '/4611686018000000001/d2',
  '/creators/12345678',
  '/overlay/abcdef0123456789abcdef',
  '/guns/1234567890',
  'The builds page',
  '',
];

test('the page shows exactly what the server will save', async () => {
  // Not a plain import, since the server isn't part of the site's own code
  const file = '../../../server/src/bugs.js';
  const server = (await import(file)) as {
    cleanText: (text: string) => string;
    cleanPage: (typed: string) => string;
  };
  for (const t of typed) {
    expect(cleanText(t)).toBe(server.cleanText(t));
    expect(cleanPage(t)).toBe(server.cleanPage(t));
    // What was cleaned once stays the same
    expect(cleanText(cleanText(t))).toBe(cleanText(t));
    expect(cleanPage(cleanPage(t))).toBe(cleanPage(t));
  }
});

test('accounts never stay in a page', () => {
  expect(cleanPage(typed[5])).toBe('/inventory');
  expect(cleanPage(typed[6])).toBe('/');
  expect(cleanPage(typed[7])).toBe('/creators');
  expect(cleanPage(typed[8])).toBe('/overlay');
});
