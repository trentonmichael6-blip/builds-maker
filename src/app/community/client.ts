import { FatalTokenError, getActiveToken } from 'app/bungie-api/authenticated-fetch';
import { getToken } from 'app/bungie-api/oauth-tokens';
import { Setup } from 'app/setups/options';
import { SignInNeeded, askToSignIn$ } from 'app/sign-in/sign-in';
import { useLocalSetting } from 'app/utils/local-setting';
import { trapped } from './Trap';
import { Build, Comment, Mode, Sort, Votes } from './types';

/** False until the community server is set up. The pages then show drafts only. */
export const communityOnline = Boolean($BUILDS_API_URL);

const sessionKey = 'bm-session';
interface Session {
  session: string;
  user: { id: string; name: string; admin: boolean };
}
const noDrafts: Build[] = [];

/** Is there a Bungie sign-in here at all? */
export const signedOut = () => !getToken();

export const useSession = () => useLocalSetting<Session | null>(sessionKey, null)[0];
export const useDrafts = () => useLocalSetting<Build[]>('bm-build-drafts', noDrafts);

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(sessionKey) ?? 'null') as Session | null;
  } catch {
    return null;
  }
}

async function request<T>(method: string, path: string, body?: unknown, session?: string) {
  let response;
  try {
    response = await fetch($BUILDS_API_URL + path, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(session && { Authorization: `Bearer ${session}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the community server. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    field?: string;
  };
  if (!response.ok) {
    throw Object.assign(new Error(data.error ?? 'Something went wrong. Try again.'), {
      status: response.status,
      field: data.field,
    });
  }
  return data;
}

/**
 * Community sign-in happens the first time someone votes, comments or posts, not
 * before. The server checks the Bungie sign-in once and does not keep it.
 */
async function signIn() {
  let token;
  try {
    token = await getActiveToken();
  } catch (e) {
    if (e instanceof FatalTokenError) {
      askToSignIn$.next('do that');
      throw new SignInNeeded();
    }
    throw e;
  }
  const session = await request<Session>('POST', '/auth', { token: token.accessToken.value });
  localStorage.setItem(sessionKey, JSON.stringify(session));
  window.dispatchEvent(new Event('storage'));
  return session;
}

/** Sign in to the community server if needed, and say who that is. */
export const ensureSession = async () => getSession() ?? (await signIn());

/** Ends the community sign-in on the server too, so a copy of its key is worth nothing. */
export function endSession() {
  const session = getSession()?.session;
  if (session && communityOnline) {
    // Even if they close the page right away
    fetch(`${$BUILDS_API_URL}/auth`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session}` },
      keepalive: true,
    }).catch(() => undefined);
  }
}

/** For the other parts of the site that talk to the community server. */
export async function act<T>(method: string, path: string, body?: unknown): Promise<T> {
  const session = getSession() ?? (await signIn());
  try {
    return await request<T>(method, path, body, session.session);
  } catch (e) {
    if ((e as { status?: number }).status === 401) {
      localStorage.removeItem(sessionKey);
      return request<T>(method, path, body, (await signIn()).session);
    }
    throw e;
  }
}

export const read = <T>(path: string) => request<T>('GET', path, undefined, getSession()?.session);

export interface ListQuery {
  sort: Sort;
  mode: Mode | '';
  classType: string;
  q: string;
  page: number;
  author?: string;
  video?: boolean;
  following?: boolean;
  beginner?: boolean;
}

export interface Person {
  id: string;
  name: string;
  creator: boolean;
  /** The title they wear */
  title?: string;
  bio: string;
  youtube: string;
  followers: number;
  following: boolean;
  builds: number;
  up: number;
  /** Weekly challenges won */
  wins?: number;
  /** Times in a weekly top 5 */
  tops?: number;
  /** Videos one of their builds was tested in */
  filmed?: number;
}

export const listBuilds = (l: ListQuery) =>
  read<{ builds: Build[]; more: boolean }>(
    `/builds?${new URLSearchParams({
      sort: l.sort,
      mode: l.mode,
      class: l.classType,
      q: l.q,
      page: String(l.page),
      author: l.author ?? '',
      video: l.video ? '1' : '',
      following: l.following ? '1' : '',
      beginner: l.beginner ? '1' : '',
    }).toString()}`,
  );
/** What the signed-in person may do. Undefined when they haven't signed in here yet. */
export const getMe = async () =>
  getSession()
    ? read<{ id: string; name: string; admin: boolean; creator: boolean }>('/me')
    : undefined;
export const getPerson = (id: string) => read<Person>(`/users/${encodeURIComponent(id)}`);
export const followPerson = (id: string, on: boolean) =>
  act<{ following: boolean; followers: number }>('POST', `/users/${id}/follow`, { on });
export const saveMyPage = (page: { bio: string; youtube: string }) => act('PUT', '/me', page);
export const setCreator = (id: string, on: boolean) => act('POST', `/creators/${id}`, { on });
export const getBuild = (id: string) => read<Build>(`/builds/${encodeURIComponent(id)}`);
export const publishBuild = ({ remix, ...b }: Partial<Build>) =>
  act<{ id: string }>('POST', '/builds', {
    ...b,
    ...(remix && 'id' in remix && { remixOf: remix.id }),
    ...trapped(),
  });
export const updateBuild = (id: string, b: unknown) =>
  act<{ id: string }>('PUT', `/builds/${id}`, b);
export const deleteBuild = (id: string) => act('DELETE', `/builds/${id}`);
export const hideBuild = (id: string, hidden: boolean) => act('PATCH', `/builds/${id}`, { hidden });
export const voteBuild = (id: string, vote: { v?: number; fun?: boolean }) =>
  act<Votes>('POST', `/builds/${id}/vote`, vote);
export const getComments = (id: string) =>
  read<{ comments: Comment[] }>(`/builds/${id}/comments`).then((r) => r.comments);
export const postComment = (id: string, text: string, parent?: string) =>
  act<{ id: string }>('POST', `/builds/${id}/comments`, { text, parent, ...trapped() });
export const deleteComment = (id: string) => act('DELETE', `/comments/${id}`);
export const voteComment = (id: string, v: number) =>
  act<{ up: number; down: number; myVote: number }>('POST', `/comments/${id}/vote`, { v });
export interface SyncRow {
  kind: string;
  key: string;
  /** null means it was deleted */
  value: string | null;
}
export const pushSync = (since: number, first: boolean, changes: SyncRow[]) =>
  act<{ rev: number; reset?: boolean; rows: SyncRow[] }>('POST', '/sync', {
    since,
    first,
    changes,
  });
export const eraseSync = () => act('DELETE', '/sync');
export const listSetups = (f: Record<string, string>) =>
  read<{ setups: Setup[] }>(`/setups?${new URLSearchParams(f).toString()}`).then((r) => r.setups);
export const saveSetup = (s: unknown) => act('PUT', '/setups', s);
export const deleteSetup = (id: string) => act('DELETE', `/setups/${id}`);
export const helpfulSetup = (id: string, on: boolean) =>
  act<{ helpful: number; myHelpful: boolean }>('POST', `/setups/${id}/helpful`, { on });
export const report = (
  kind: 'build' | 'comment' | 'setup' | 'idea',
  target: string,
  reason: string,
) => act('POST', '/reports', { kind, target, reason });
export const banUser = (id: string) => act('POST', `/ban/${id}`, {});
export const eraseMyPosts = async () => {
  await act('DELETE', '/me');
  localStorage.removeItem(sessionKey);
  window.dispatchEvent(new Event('storage'));
};
