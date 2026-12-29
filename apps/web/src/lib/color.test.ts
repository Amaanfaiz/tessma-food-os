// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BLACK, INK, WHITE, brandThemeVars, contrastRatio, readableTextOn, relativeLuminance } from "./color";

describe("contrast maths", () => {
  it("matches the WCAG reference values", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBe(1);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("rejects malformed colours", () => {
    expect(() => relativeLuminance("red")).toThrow();
  });

  it("picks white on dark and black on light backgrounds", () => {
    expect(readableTextOn("#0a665a")).toBe(WHITE);
    expect(readableTextOn("#ffd54f")).toBe(BLACK);
  });

  it("always yields at least 4.5:1 text, for any brand colour", () => {
    // Every 17th step of each channel (4,096 colours), plus the known worst case #777777.
    expect(contrastRatio("#777777", readableTextOn("#777777"))).toBeGreaterThanOrEqual(4.5);
    for (let r = 0; r < 256; r += 17)
      for (let g = 0; g < 256; g += 17)
        for (let b = 0; b < 256; b += 17) {
          const bg = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
          expect(contrastRatio(bg, readableTextOn(bg))).toBeGreaterThanOrEqual(4.5);
        }
  });

  it("falls back to the platform accent for missing or invalid colours", () => {
    expect(brandThemeVars(undefined)["--accent"]).toBe("#0a665a");
    expect(brandThemeVars("blue")["--accent"]).toBe("#0a665a");
    expect(brandThemeVars("#b3261e")).toEqual({ "--accent": "#b3261e", "--on-accent": WHITE });
  });
});

/** Reads the colour tokens from globals.css, the single source of truth: the plain look, and what the customer look changes in light and in dark. */
function tokens() {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const customerBlock = /^\.customer \{[^}]*\}/m.exec(css)?.[0];
  const darkBlock = /^ {2}\.customer \{[^}]*\}/m.exec(css)?.[0];
  if (!customerBlock || !darkBlock) throw new Error("No .customer block, or none for dark, in globals.css");
  const read = (text: string): Record<string, string> =>
    Object.fromEntries([...text.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  const plain = read(css.replace(customerBlock, "").replace(darkBlock, ""));
  const changed = read(customerBlock);
  const customer = { ...plain, ...changed };
  return { plain, changed, customer, "customer, dark": { ...customer, ...read(darkBlock) } };
}

describe.each(["plain", "customer", "customer, dark"] as const)("design tokens (globals.css), %s look, meet WCAG 2.2 AA", (look) => {
  const t = tokens()[look];

  // [foreground, background, minimum ratio]: 4.5 for text, 3 for UI boundaries and large text.
  const pairs: [string, string, number][] = [
    ["ink", "surface", 4.5],
    ["ink", "canvas", 4.5],
    ["ink-muted", "surface", 4.5],
    ["ink-muted", "canvas", 4.5],
    ["primary-600", "surface", 4.5],
    ["primary-700", "surface", 4.5],
    ["primary-700", "canvas", 4.5],
    ["primary-700", "primary-50", 4.5],
    ["on-primary", "primary-600", 4.5],
    ["on-primary", "primary-700", 4.5],
    ["border-strong", "surface", 3],
    ["border-strong", "canvas", 3],
    ["focus", "surface", 3],
    ["focus", "canvas", 3],
    ["danger-700", "danger-50", 4.5],
    ["danger-700", "surface", 4.5],
    ["danger-700", "canvas", 4.5],
    ["success-700", "success-50", 4.5],
    ["warning-800", "warning-50", 4.5],
    ["info-700", "info-50", 4.5],
    ["gold", "surface", 4.5],
    ["gold", "canvas", 4.5],
    ["on-highlight", "highlight", 4.5],
    ["on-panel", "panel", 4.5],
    ["on-panel", "panel-raised", 4.5],
    ["ink", "primary-50", 4.5],
    ["ink", "success-50", 4.5],
    ["surface", "success-700", 4.5], // a tick on a finished step
    ["surface", "danger-700", 4.5], // a danger button
    ["surface", "danger-600", 4.5],
  ];

  it.each(pairs)("%s on %s ≥ %s:1", (fg, bg, min) => {
    expect(t[fg], `missing token ${fg}`).toBeDefined();
    expect(t[bg], `missing token ${bg}`).toBeDefined();
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });
});

it("the plain look uses the same ink as the colour helper", () => {
  expect(tokens().plain.ink).toBe(INK);
});

describe("gallery colours", () => {
  it("match the real tokens in globals.css", async () => {
    const { COLOURS, CUSTOMER_COLOURS } = await import("@/design/colours");
    const { plain, changed } = tokens();
    for (const [name, hex] of COLOURS) expect(plain[name], name).toBe(hex);
    expect(Object.fromEntries(CUSTOMER_COLOURS)).toEqual(changed);
  });
});
