import { randomBytes, timingSafeEqual } from "node:crypto";

export const STATE_COOKIE = "github_oauth_state";
export const NEXT_COOKIE = "github_oauth_next";
export const CALLBACK_PATH = "/auth/github/callback";

/**
 * The one origin sign-in runs on. GitHub only accepts the exact callback URL
 * registered on the app, so production always uses the canonical `site.url`
 * (never whatever host the visitor typed, e.g. the bare domain). `pnpm dev`
 * uses its own origin.
 */
export function authOrigin(requestOrigin: string, siteUrl: string, dev: boolean): string {
  return dev ? requestOrigin : new URL(siteUrl).origin;
}

export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  return next;
}

export interface GithubApp {
  clientId: string;
  clientSecret: string;
}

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

export async function githubUser(
  app: GithubApp,
  code: string,
  redirectUri: string,
  fetcher: typeof fetch = fetch,
): Promise<{ id: number; login: string }> {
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
  const user = (await userRes.json()) as { id?: unknown; login?: unknown };
  if (!userRes.ok || typeof user.id !== "number" || typeof user.login !== "string") {
    throw new Error(`Couldn't read your GitHub account (${userRes.status})`);
  }
  return { id: user.id, login: user.login };
}
