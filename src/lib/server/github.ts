import { randomBytes, timingSafeEqual } from "node:crypto";

/**
 * "Sign in with GitHub" for the editor, via a GitHub OAuth app.
 *
 * No scopes are requested: we only read who you are (`GET /user`), check the
 * numeric id against `site.ownerGithubId`, and throw the GitHub token away.
 * Nothing is stored except the editor's own session cookie.
 */

export const STATE_COOKIE = "github_oauth_state";

export interface GithubApp {
  clientId: string;
  clientSecret: string;
}

/** The OAuth app from env, or null if sign-in with GitHub isn't set up. */
export function githubApp(env: Record<string, string | undefined>): GithubApp | null {
  const clientId = env.GITHUB_CLIENT_ID;
  const clientSecret = env.GITHUB_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const newState = () => randomBytes(32).toString("base64url");

export function statesMatch(expected: string | undefined, given: string | null): boolean {
  if (!expected || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function authorizeUrl(app: GithubApp, redirectUri: string, state: string): string {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: redirectUri,
    state,
    scope: "",
    allow_signup: "false",
  }).toString();
  return url.href;
}

/** Exchange the callback `code` for the GitHub user id it belongs to. */
export async function githubUserId(
  app: GithubApp,
  code: string,
  redirectUri: string,
  fetcher: typeof fetch = fetch,
): Promise<number> {
  const tokenRes = await fetcher("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: app.clientId,
      client_secret: app.clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  const token = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tokenRes.ok || !token.access_token) {
    throw new Error(`GitHub didn't accept the sign-in (${token.error ?? tokenRes.status})`);
  }

  const userRes = await fetcher("https://api.github.com/user", {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token.access_token}`,
      "user-agent": "blog-editor",
    },
  });
  const user = (await userRes.json()) as { id?: unknown };
  if (!userRes.ok || typeof user.id !== "number") {
    throw new Error(`Couldn't read your GitHub account (${userRes.status})`);
  }
  return user.id;
}
