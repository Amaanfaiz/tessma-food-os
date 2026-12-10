import type { SampleModifierGroup, SampleProduct } from "./sample-menu";

/** Chosen option ids per modifier group. */
export type Selections = Record<string, string[]>;

/** Default choices: the first option of every required single-choice group. */
export function defaultSelections(product: SampleProduct): Selections {
  return Object.fromEntries(
    product.groups.map((g) => [g.id, g.min === 1 && g.max === 1 ? [g.options[0].id] : []]),
  );
}

/** Problems with the choices, one message per group (empty when the choices are valid). */
export function selectionErrors(groups: SampleModifierGroup[], selections: Selections): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const g of groups) {
    const n = (selections[g.id] ?? []).filter((id) => g.options.some((o) => o.id === id)).length;
    if (n < g.min) errors[g.id] = g.min === 1 ? "Choose one." : `Choose at least ${g.min}.`;
    else if (n > g.max) errors[g.id] = `Choose up to ${g.max}.`;
  }
  return errors;
}

/** Price of one item with its chosen options, in pence. */
export function unitPricePence(product: SampleProduct, selections: Selections): number {
  let total = product.pricePence;
  for (const g of product.groups) {
    for (const o of g.options) if ((selections[g.id] ?? []).includes(o.id)) total += o.priceDeltaPence;
  }
  return total;
}
