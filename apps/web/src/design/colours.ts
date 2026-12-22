/** Colour tokens shown in the gallery. Must match globals.css (checked by color.test.ts). */
export const COLOURS: [name: string, hex: string][] = [
  ["primary-600", "#0a665a"],
  ["primary-700", "#08544a"],
  ["primary-50", "#e7f5f2"],
  ["ink", "#16191f"],
  ["ink-muted", "#5a6270"],
  ["border-strong", "#767f8e"],
  ["canvas", "#f6f7f9"],
  ["focus", "#1d4ed8"],
  ["danger-700", "#a31d1d"],
  ["success-700", "#1d6b34"],
  ["warning-800", "#7a4a00"],
  ["info-700", "#1e4fbf"],
];

/** Tokens the customer look changes (the `.customer` block). Everything else is shared. */
export const CUSTOMER_COLOURS: [name: string, hex: string][] = [
  ["canvas", "#faf6f0"],
  ["ink", "#1f1916"],
  ["ink-muted", "#5e554d"],
  ["border-strong", "#7a6e61"],
  ["border", "#e6ddd0"],
];
