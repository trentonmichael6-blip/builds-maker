import { infoLog } from 'app/utils/log';
import { dedupePromise } from 'app/utils/promises';
import { HttpStatusError, toHttpStatusError } from './http-client';
import { Token, Tokens, setToken } from './oauth-tokens';

/**
 * Bungie only gives out tokens to apps that know their client secret. The secret can't be in the
 * site, where anyone could read it, so our server adds it. See server/src/signin.js.
 */
async function askForTokens(path: string, body: Record<string, string>): Promise<Tokens> {
  if (!$BUILDS_API_URL) {
    throw new Error("Sign-in isn't set up on this copy of the site.");
  }
  const response = await fetch($BUILDS_API_URL + path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    throw readable(await toHttpStatusError(response));
  }
  return handleAccessToken((await response.json()) as OauthTokenResponse);
}

/** Show the server's own words, and not the raw answer around them. */
function readable(error: HttpStatusError) {
  try {
    const said = JSON.parse(error.responseBody ?? '') as {
      error?: string;
      error_description?: string;
    };
    error.message =
      said.error_description === undefined && said.error
        ? said.error
        : `Bungie.net turned that sign-in down. Go back and try again. ${said.error_description ?? ''}`.trim();
  } catch {
    error.message = 'Sign-in isn’t working right now. Try again in a few minutes.';
  }
  return error;
}

/**
 * Get a new token given a valid refresh token. This can throw with a
 * full HTTP response!
 */
export const getAccessTokenFromRefreshToken = dedupePromise(
  async (refreshToken: Token): Promise<Tokens> => {
    const token = await askForTokens('/signin/refresh', { refreshToken: refreshToken.value });
    setToken(token);
    infoLog('bungie auth', 'Successfully updated auth token from refresh token.');
    return token;
  },
);

export function getAccessTokenFromCode(code: string): Promise<Tokens> {
  return askForTokens('/signin/code', { code });
}

interface OauthTokenResponse {
  access_token: string;
  expires_in: number;
  membership_id: string;
  refresh_token?: string;
  refresh_expires_in: number;
}

function handleAccessToken(response: OauthTokenResponse | undefined): Tokens {
  if (response?.access_token) {
    const data = response;
    const inception = Date.now();
    const accessToken: Token = {
      value: data.access_token,
      expires: data.expires_in,
      name: 'access',
      inception,
    };

    const tokens: Tokens = {
      accessToken,
      bungieMembershipId: data.membership_id,
    };

    if (data.refresh_token) {
      tokens.refreshToken = {
        value: data.refresh_token,
        expires: data.refresh_expires_in,
        name: 'refresh',
        inception,
      };
    }

    return tokens;
  } else {
    throw new Error('There was no sign-in in the answer. Try again.');
  }
}
