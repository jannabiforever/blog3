import { describe, expect, it, vi } from "vitest";
import { authOrigin, authorizeUrl, githubApp, githubUser, safeNext, statesMatch } from "./github";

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

  it("always uses the canonical site origin in production", () => {
    const site = "https://www.yujungin.com";
    expect(authOrigin("https://yujungin.com", site, false)).toBe("https://www.yujungin.com");
    expect(authOrigin("https://www.yujungin.com", site, false)).toBe("https://www.yujungin.com");
    expect(authOrigin("http://localhost:5173", site, true)).toBe("http://localhost:5173");
  });

  it("compares state strictly", () => {
    expect(statesMatch("abc", "abc")).toBe(true);
    expect(statesMatch("abc", "abd")).toBe(false);
    expect(statesMatch("abc", "ab")).toBe(false);
    expect(statesMatch(undefined, "abc")).toBe(false);
    expect(statesMatch("abc", null)).toBe(false);
  });

  it("only allows same-site paths after sign-in", () => {
    expect(safeNext("/posts/a")).toBe("/posts/a");
    expect(safeNext("/write", "/x")).toBe("/write");
    for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil.test", "posts"]) {
      expect(safeNext(bad)).toBe("/");
    }
  });

  it("exchanges the code and returns the GitHub user", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ access_token: "gho_x" }))
      .mockResolvedValueOnce(json({ id: 51292893, login: "someone" }));
    await expect(githubUser(app, "code", "https://x.test/cb", fetcher)).resolves.toEqual({
      id: 51292893,
      login: "someone",
    });
    expect(fetcher.mock.calls[1][1].headers.authorization).toBe("Bearer gho_x");
  });

  it("fails when GitHub rejects the code", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({ error: "bad_verification_code" }));
    await expect(githubUser(app, "code", "https://x.test/cb", fetcher)).rejects.toThrow(
      /bad_verification_code/,
    );
  });
});
