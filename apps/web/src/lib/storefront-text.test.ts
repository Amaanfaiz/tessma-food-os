// @vitest-environment node
import { describe, expect, it } from "vitest";
import { choiceRule } from "./storefront-text";

describe("choiceRule", () => {
  it.each([
    [1, 1, "Required: pick 1"],
    [2, 2, "Required: pick 2"],
    [1, 3, "Required: pick 1 to 3"],
    [0, 1, "Optional: pick 1"],
    [0, 4, "Optional: up to 4"],
  ])("min %i, max %i → %s", (min, max, text) => {
    expect(choiceRule(min, max)).toBe(text);
  });
});
