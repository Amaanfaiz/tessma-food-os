// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ALLERGENS } from "./allergens";
import { formatPence, formatPriceDelta, parsePounds, penceToInput } from "./money";

describe("money", () => {
  it("formats pence as pounds", () => {
    expect(formatPence(895)).toBe("£8.95");
    expect(formatPence(0)).toBe("£0.00");
    expect(formatPence(123456)).toBe("£1,234.56");
  });

  it("refuses fractions of a penny", () => {
    expect(() => formatPence(8.5)).toThrow();
  });

  it("formats option price differences", () => {
    expect(formatPriceDelta(150)).toBe("+£1.50");
    expect(formatPriceDelta(0)).toBe("");
    expect(formatPriceDelta(-50)).toBe("−£0.50");
  });
});

describe("allergens", () => {
  it("has a label for exactly the 14 allergens the database knows", () => {
    const schema = readFileSync(resolve(process.cwd(), "../api/prisma/schema.prisma"), "utf8");
    const block = /enum Allergen \{([^}]*)\}/.exec(schema)?.[1] ?? "";
    const dbKeys = block.split("\n").map((l) => l.trim()).filter((l) => /^[a-z_]+$/.test(l));
    expect(dbKeys).toHaveLength(14);
    expect(Object.keys(ALLERGENS).sort()).toEqual(dbKeys.sort());
  });
});

describe("parsePounds", () => {
  it("reads pounds and pence into whole pence without float errors", () => {
    expect(parsePounds("8.95")).toBe(895);
    expect(parsePounds("£8.95")).toBe(895);
    expect(parsePounds(" £ 12.50 ")).toBe(1250);
    expect(parsePounds("8.9")).toBe(890);
    expect(parsePounds("8")).toBe(800);
    expect(parsePounds("0.07")).toBe(7);
    expect(parsePounds("1.13")).toBe(113); // 1.13 * 100 = 112.99999999999999 in floats
  });

  it("rejects anything that is not a plain amount", () => {
    for (const bad of ["", "-1", "8.955", "eight", "8,95", "1e3", "£", ".5", "8."]) expect(parsePounds(bad)).toBeNull();
  });

  it("round-trips with penceToInput", () => {
    for (const pence of [0, 7, 120, 895, 123456]) expect(parsePounds(penceToInput(pence))).toBe(pence);
  });
});
