// @vitest-environment node
import { expect, it } from "vitest";
import { packingText } from "./packing";

it("says what to pack, and nothing when nothing was asked for", () => {
  expect(packingText({ cutlerySets: 0, napkins: false })).toBe("");
  expect(packingText({ cutlerySets: 1, napkins: false })).toBe("1 cutlery set");
  expect(packingText({ cutlerySets: 0, napkins: true })).toBe("napkins");
  expect(packingText({ cutlerySets: 4, napkins: true })).toBe("4 cutlery sets and napkins");
});
