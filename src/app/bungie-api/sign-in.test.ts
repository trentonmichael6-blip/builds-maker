import { FatalTokenError, getActiveToken } from './authenticated-fetch';
import { getAccessTokenFromCode } from './oauth';
import { getToken, setToken } from './oauth-tokens';

const HOUR = 3_600_000;
const given = {
  access_token: 'new',
  expires_in: 3600,
  refresh_token: 'next',
  refresh_expires_in: 7776000,
  membership_id: '7',
};
let calls: [string, unknown][] = [];
function server(status: number, body: unknown) {
  calls = [];
  globalThis.fetch = ((url: string, init: RequestInit) => {
    calls.push([url, JSON.parse(init.body as string)]);
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return status
      ? Promise.resolve({
          ok: status === 200,
          status,
          statusText: '',
          text: () => Promise.resolve(text),
          json: () => Promise.resolve(body),
        })
      : Promise.reject(new TypeError('Failed to fetch'));
  }) as unknown as typeof fetch;
}
const token = (name: 'access' | 'refresh', value: string, expires: number, age: number) => ({
  name,
  value,
  expires,
  inception: Date.now() - age,
});
const signedIn = (age: number) =>
  setToken({
    accessToken: token('access', 'old', 3600, age),
    refreshToken: token('refresh', 'r1', 7776000, age),
    bungieMembershipId: '7',
  });

beforeEach(() => {
  localStorage.clear();
  (globalThis as Record<string, unknown>).$BUILDS_API_URL = 'https://api.test';
});

test('a sign-in code goes to our server, with no secret', async () => {
  server(200, given);
  const t = await getAccessTokenFromCode('abc');
  expect(calls).toEqual([['https://api.test/signin/code', { code: 'abc' }]]);
  expect(t.accessToken.value).toBe('new');
  expect(t.refreshToken?.value).toBe('next');
});

test('a sign-in that is still good is used as it is', async () => {
  server(200, given);
  signedIn(HOUR / 2);
  expect((await getActiveToken()).accessToken.value).toBe('old');
  expect(calls).toEqual([]);
});

test('an old one is refreshed once, however many ask', async () => {
  server(200, given);
  signedIn(2 * HOUR);
  const all = await Promise.all([getActiveToken(), getActiveToken(), getActiveToken()]);
  expect(all.map((t) => t.accessToken.value)).toEqual(['new', 'new', 'new']);
  expect(calls).toEqual([['https://api.test/signin/refresh', { refreshToken: 'r1' }]]);
  expect(getToken()?.refreshToken?.value).toBe('next');
});

test.each([
  ['unreachable', 0, ''],
  ['broken', 500, { error: 'Something broke on our side. Try again.' }],
  ['down', 502, { error: 'Bungie.net isn’t answering right now.' }],
  ['missing its secret', 503, { error: 'Sign-in is down', setup: true }],
  ['busy', 429, { error: 'Too many' }],
  ['showing an error page', 503, '<html>'],
])('nobody is signed out while the server is %s', async (_, status, body) => {
  server(status, body);
  signedIn(2 * HOUR);
  const error = await getActiveToken().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(Error);
  expect(error).not.toBeInstanceOf(FatalTokenError);
  expect(getToken()?.refreshToken?.value).toBe('r1');
  // And it works again once the server is back
  server(200, given);
  expect((await getActiveToken()).accessToken.value).toBe('new');
});

test('a sign-in Bungie ended does need a new one', async () => {
  server(400, { error: 'server_error', error_description: 'AuthorizationRecordRevoked' });
  signedIn(2 * HOUR);
  await expect(getActiveToken()).rejects.toBeInstanceOf(FatalTokenError);
});

test('people see words, not the raw answer', async () => {
  server(503, { error: 'Sign-in is down while we update it.', setup: true });
  await expect(getAccessTokenFromCode('abc')).rejects.toThrow(
    /^Sign-in is down while we update it.$/,
  );
  server(502, '<html>');
  await expect(getAccessTokenFromCode('abc')).rejects.toThrow('Try again in a few minutes');
});
