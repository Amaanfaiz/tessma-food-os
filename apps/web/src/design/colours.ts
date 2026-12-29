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

/** Tokens the customer look changes, in light (the `.customer` block). Everything else is shared. */
export const CUSTOMER_COLOURS: [name: string, hex: string][] = [
  ["primary-50", "#fdeee3"],
  ["primary-100", "#fbdcc6"],
  ["primary-600", "#c2410c"],
  ["primary-700", "#9a3412"],
  ["canvas", "#fbf7f0"],
  ["border", "#e9dfcf"],
  ["border-strong", "#7d7060"],
  ["ink", "#1b1611"],
  ["ink-muted", "#665b4e"],
  ["gold", "#7a5710"],
  ["highlight", "#241812"],
  ["on-highlight", "#ffffff"],
  ["panel", "#17120d"],
  ["panel-raised", "#2e2519"],
  ["on-panel", "#f7f1e5"],
];
