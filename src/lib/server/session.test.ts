import { describe, expect, it } from "vitest";
import { createSession, readSession } from "./session";

const secret = "x".repeat(40);
const user = { id: 51292893, login: "someone" };
const now = Date.UTC(2026, 11, 15);

describe("session cookie", () => {
  it("round-trips the user until it expires", () => {
    const cookie = createSession(secret, user, now);
    expect(readSession(cookie, secret, now + 1000)).toEqual(user);
    expect(readSession(cookie, secret, now + 31 * 24 * 3600 * 1000)).toBeNull();
  });

  it("rejects tampering with any part", () => {
    const [id, login, expiry, mac] = createSession(secret, user, now).split(".");
    expect(readSession(`1.${login}.${expiry}.${mac}`, secret, now)).toBeNull();
    expect(readSession(`${id}.other.${expiry}.${mac}`, secret, now)).toBeNull();
    expect(readSession(`${id}.${login}.${Number(expiry) + 1}.${mac}`, secret, now)).toBeNull();
    expect(readSession(`${id}.${login}.${expiry}.${mac}x`, secret, now)).toBeNull();
  });

  it("rejects cookies signed with an old token, and garbage", () => {
    const cookie = createSession(secret, user, now);
    expect(readSession(cookie, "y".repeat(40), now)).toBeNull();
    expect(readSession(cookie, undefined, now)).toBeNull();
    expect(readSession(undefined, secret, now)).toBeNull();
    expect(readSession("a.b.c", secret, now)).toBeNull();
  });

  it("refuses to sign a login that could break the format", () => {
    expect(() => createSession(secret, { id: 1, login: "a.b" })).toThrow();
  });
});
