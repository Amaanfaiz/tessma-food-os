import type { StorefrontOptionGroup, StorefrontProduct } from "./storefront-types";

/**
 * Option choices in the browser, for instant feedback. The server checks them again and decides
 * the price (POST …/basket); these rules mirror its rules.
 */
export type Selections = Record<string, string[]>;

/** The first option of every "choose exactly 1" group; nothing else. */
export function defaultSelections(groups: StorefrontOptionGroup[]): Selections {
  return Object.fromEntries(
    groups.map((g) => [g.id, g.minSelect === 1 && g.maxSelect === 1 && g.options.length > 0 ? [g.options[0].id] : []]),
  );
}

/** The choices behind these option ids. Options that are gone are left out; a group left empty gets its default. */
export function selectionsFrom(groups: StorefrontOptionGroup[], optionIds: string[]): Selections {
  const defaults = defaultSelections(groups);
  return Object.fromEntries(
    groups.map((g) => {
      const chosen = g.options.map((o) => o.id).filter((id) => optionIds.includes(id));
      return [g.id, chosen.length > 0 ? chosen : (defaults[g.id] ?? [])];
    }),
  );
}

/** One message per group whose choices break its limits. Empty when everything is fine. */
export function selectionErrors(groups: StorefrontOptionGroup[], selections: Selections): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const g of groups) {
    const n = (selections[g.id] ?? []).filter((id) => g.options.some((o) => o.id === id)).length;
    if (n < g.minSelect) errors[g.id] = g.minSelect === 1 ? "Choose one." : `Choose at least ${g.minSelect}.`;
    else if (n > g.maxSelect) errors[g.id] = `Choose up to ${g.maxSelect}.`;
  }
  return errors;
}

/** Chosen option ids in menu order (stable, so the same choices make the same basket line). */
export function chosenOptions(groups: StorefrontOptionGroup[], selections: Selections) {
  return groups.flatMap((g) => g.options.filter((o) => (selections[g.id] ?? []).includes(o.id)));
}

export function unitPricePence(product: StorefrontProduct, selections: Selections): number {
  return product.pricePence + chosenOptions(product.optionGroups, selections).reduce((n, o) => n + o.priceDeltaPence, 0);
}

/** A group needing more choices than it has available options makes the dish unorderable for now. */
export function canBeOrdered(product: StorefrontProduct): boolean {
  return product.isAvailable && product.optionGroups.every((g) => g.options.length >= g.minSelect);
}
