import { describe, expect, it } from "vitest";
import { ImageError, MAX_IMAGE_BYTES, contentTypeOf, imageKey } from "./images";

describe("imageKey", () => {
  const now = new Date("2026-12-15T09:00:00Z");

  it("names an upload by day and a random id, keeping its type", () => {
    const key = imageKey("image/png", 1200, now, "abcdefghij");
    expect(key).toBe("20261215-abcdefghij.png");
    expect(contentTypeOf(key)).toBe("image/png");
  });

  it("refuses SVG and other types", () => {
    expect(() => imageKey("image/svg+xml", 100, now)).toThrow(ImageError);
    expect(() => imageKey("text/html", 100, now)).toThrow(ImageError);
  });

  it("refuses empty and oversized files", () => {
    expect(() => imageKey("image/jpeg", 0, now)).toThrow(ImageError);
    expect(() => imageKey("image/jpeg", MAX_IMAGE_BYTES + 1, now)).toThrow(ImageError);
  });
});

describe("contentTypeOf", () => {
  it("only serves keys the uploader could have made", () => {
    expect(contentTypeOf("../secrets.png")).toBeNull();
    expect(contentTypeOf("20261215-abcdefghij.svg")).toBeNull();
    expect(contentTypeOf("20261215-abcdefghij.webp")).toBe("image/webp");
  });
});
