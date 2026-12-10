/**
 * Colour maths for accessible brand theming (WCAG 2.2 contrast formula).
 * Brand colours come from the database, so readable text colours are computed, never guessed.
 */

const HEX = /^#([0-9a-f]{6})$/i;

export function isHexColor(value: string): boolean {
  return HEX.test(value);
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  const m = HEX.exec(hex);
  if (!m) throw new Error(`Not a #RRGGBB colour: ${hex}`);
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio between two colours, 1 to 21. Normal text needs 4.5, large text and UI parts 3. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const WHITE = "#ffffff";
/** The body text token (globals.css --color-ink). */
export const INK = "#16191f";
/**
 * Text on brand colours is white or pure black. With ink (#16191f) instead of black, some
 * mid-tone colours (e.g. #777777) reach only 4.48:1 either way; black guarantees >= 4.58:1.
 */
export const BLACK = "#000000";

/** White or black, whichever is easier to read on `background` (always >= 4.5:1). */
export function readableTextOn(background: string): string {
  return contrastRatio(background, WHITE) >= contrastRatio(background, BLACK) ? WHITE : BLACK;
}

/** Fallback accent when a brand colour is missing or invalid (platform teal). */
export const DEFAULT_ACCENT = "#0a665a";

/** CSS variables for a brand-themed area: --accent and --on-accent (always ≥ 4.5:1). */
export function brandThemeVars(color: string | null | undefined): Record<"--accent" | "--on-accent", string> {
  const accent = color && isHexColor(color) ? color : DEFAULT_ACCENT;
  return { "--accent": accent, "--on-accent": readableTextOn(accent) };
}
