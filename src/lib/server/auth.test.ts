import { describe, expect, it } from "vitest";
import { checkBearer, MIN_TOKEN_LENGTH } from "./auth";

const secret = "s".repeat(MIN_TOKEN_LENGTH);

describe("checkBearer", () => {
  it("accepts the configured token", () => {
    expect(checkBearer(`Bearer ${secret}`, secret)).toBe("ok");
    expect(checkBearer(`bearer ${secret}`, secret)).toBe("ok");
  });

  it.each([null, "", secret, `Basic ${secret}`, `Bearer ${secret}x`, `Bearer ${secret} extra`])(
    "rejects %j",
    (header) => {
      expect(checkBearer(header, secret)).toBe("unauthorized");
    },
  );

  it("is disabled when no secret, or a too-short one, is configured", () => {
    expect(checkBearer(`Bearer ${secret}`, undefined)).toBe("not-configured");
    expect(checkBearer("Bearer short", "short")).toBe("not-configured");
  });
});
