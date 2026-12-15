import { describe, expect, it } from "vitest";
import { universeOf } from "./universes";

describe("universeOf", () => {
  it("matches Korean and English names, case-insensitively", () => {
    expect(universeOf("물리").key).toBe("physics");
    expect(universeOf(" Math ").key).toBe("math");
    expect(universeOf("Software").key).toBe("dev");
  });

  it("folds daily notes and unknown categories into Thoughts", () => {
    expect(universeOf("일상").key).toBe("thoughts");
    expect(universeOf("Neuroscience").key).toBe("thoughts");
  });
});
