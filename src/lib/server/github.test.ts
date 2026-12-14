import { describe, expect, it, vi } from "vitest";
import { authorizeUrl, githubApp, githubUserId, statesMatch } from "./github";

const app = { clientId: "cid", clientSecret: "secret" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("github sign-in helpers", () => {
  it("is off unless both client id and secret are set", () => {
    expect(githubApp({})).toBeNull();
    expect(githubApp({ GITHUB_CLIENT_ID: "a" })).toBeNull();
    expect(githubApp({ GITHUB_CLIENT_ID: "a", GITHUB_CLIENT_SECRET: "b" })).toEqual({
      clientId: "a",
      clientSecret: "b",
    });
  });

  it("builds an authorize URL with no scopes and the state", () => {
    const url = new URL(authorizeUrl(app, "https://x.test/cb", "st"));
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "cid",
      redirect_uri: "https://x.test/cb",
      state: "st",
      scope: "",
    });
  });

  it("compares state strictly", () => {
    expect(statesMatch("abc", "abc")).toBe(true);
    expect(statesMatch("abc", "abd")).toBe(false);
    expect(statesMatch("abc", "ab")).toBe(false);
    expect(statesMatch(undefined, "abc")).toBe(false);
    expect(statesMatch("abc", null)).toBe(false);
  });

  it("exchanges the code and returns the numeric user id", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ access_token: "gho_x" }))
      .mockResolvedValueOnce(json({ id: 51292893, login: "someone" }));
    await expect(githubUserId(app, "code", "https://x.test/cb", fetcher)).resolves.toBe(51292893);
    expect(fetcher.mock.calls[1][1].headers.authorization).toBe("Bearer gho_x");
  });

  it("fails when GitHub rejects the code", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({ error: "bad_verification_code" }));
    await expect(githubUserId(app, "code", "https://x.test/cb", fetcher)).rejects.toThrow(
      /bad_verification_code/,
    );
  });
});
