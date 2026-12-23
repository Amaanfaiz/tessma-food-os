/**
 * Prices a basket from the catalogue: pure, no database, unit-tested. The server is the only
 * place a price is decided; whatever a browser shows is an estimate.
 *
 * Prices include VAT (UK consumer prices). The VAT inside a line is
 * round(lineTotal × rate / (100% + rate)), worked out per line in whole pence. A discount is shared
 * over the lines first, because VAT is due on what the customer really pays (ADR 0012).
 */
export const MAX_QUANTITY = 20;

/** What a discount code takes off: `value` is whole percent, or pence. */
export interface DiscountRule {
  kind: 'percent' | 'amount';
  value: number;
  minSpendPence: number;
}
/** A code the customer typed: the rule if it can be used now, otherwise why not. */
export type EnteredDiscount = { code: string } & ({ rule: DiscountRule } | { problem: string });

export interface BasketLineInput {
  productId: string;
  optionIds: string[];
  quantity: number;
}

export interface CatalogueOption {
  id: string;
  name: string;
  priceDeltaPence: number;
  isAvailable: boolean;
}
export interface CatalogueGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: CatalogueOption[];
}
export interface CatalogueProduct {
  id: string;
  name: string;
  pricePence: number;
  vatRateBps: number;
  isAvailable: boolean;
  brand: { slug: string; name: string };
  groups: CatalogueGroup[];
}

export type LineProblem =
  | { code: 'not_available'; message: string }
  | { code: 'sold_out'; message: string }
  | { code: 'option_not_available'; message: string }
  | { code: 'invalid_options'; message: string };

export interface PricedLine {
  productId: string;
  name: string;
  brand: { slug: string; name: string };
  options: { id: string; name: string; priceDeltaPence: number }[];
  optionIds: string[];
  quantity: number;
  unitPricePence: number;
  /** Before the discount. */
  lineTotalPence: number;
  /** This line's share of the discount. */
  discountPence: number;
  vatPence: number;
  problem: LineProblem | null;
}

export interface PricedBasket {
  lines: PricedLine[];
  itemCount: number;
  subtotalPence: number;
  /** The code the customer typed. With a `problem` it takes nothing off, but doesn't stop the order. */
  discount: { code: string; problem: string | null } | null;
  discountPence: number;
  /** What the customer pays. */
  totalPence: number;
  vatPence: number;
  canCheckout: boolean;
}

export function vatIncluded(grossPence: number, rateBps: number): number {
  return Math.round((grossPence * rateBps) / (10000 + rateBps));
}

const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

/** Rounded down, and never the whole price: a payment provider can't take £0. */
export function discountOn(subtotalPence: number, { kind, value }: DiscountRule): number {
  const off = kind === 'percent' ? Math.floor((subtotalPence * value) / 100) : value;
  return Math.max(0, Math.min(off, subtotalPence - 1));
}

/** Shares an amount over the lines by their price. The shares always add up to it, to the penny. */
export function shareOut(amount: number, lineTotals: number[]): number[] {
  const total = lineTotals.reduce((n, t) => n + t, 0);
  if (total === 0) return lineTotals.map(() => 0);
  let before = 0;
  return lineTotals.map((t) => {
    const from = Math.floor((amount * before) / total);
    before += t;
    return Math.floor((amount * before) / total) - from;
  });
}

export function priceBasket(
  input: BasketLineInput[],
  catalogue: Map<string, CatalogueProduct>,
  entered: EnteredDiscount | null = null,
): PricedBasket {
  const lines = input.map((line) => priceLine(line, catalogue.get(line.productId)));
  // Lines with a problem are shown (so the customer can see and remove them) but not charged.
  const ok = lines.filter((l) => l.problem === null);
  const subtotalPence = ok.reduce((n, l) => n + l.lineTotalPence, 0);

  let problem: string | null = null;
  let discountPence = 0;
  if (entered && 'problem' in entered) problem = entered.problem;
  else if (entered) {
    const { rule } = entered;
    const missing = rule.minSpendPence - subtotalPence;
    if (missing > 0) problem = `Add ${pounds(missing)} more to use this code. It works from ${pounds(rule.minSpendPence)}.`;
    else discountPence = discountOn(subtotalPence, rule);
  }
  shareOut(discountPence, ok.map((l) => l.lineTotalPence)).forEach((share, i) => {
    if (share === 0) return;
    const line = ok[i];
    line.discountPence = share;
    line.vatPence = vatIncluded(line.lineTotalPence - share, catalogue.get(line.productId)!.vatRateBps);
  });

  return {
    lines,
    itemCount: ok.reduce((n, l) => n + l.quantity, 0),
    subtotalPence,
    discount: entered && { code: entered.code, problem },
    discountPence,
    totalPence: subtotalPence - discountPence,
    vatPence: ok.reduce((n, l) => n + l.vatPence, 0),
    canCheckout: lines.length > 0 && ok.length === lines.length,
  };
}

function priceLine(line: BasketLineInput, product: CatalogueProduct | undefined): PricedLine {
  if (!product) {
    return {
      productId: line.productId,
      name: 'Item no longer on the menu',
      brand: { slug: '', name: '' },
      options: [],
      optionIds: line.optionIds,
      quantity: line.quantity,
      unitPricePence: 0,
      lineTotalPence: 0,
      discountPence: 0,
      vatPence: 0,
      problem: { code: 'not_available', message: 'This item is no longer on the menu here.' },
    };
  }

  const chosen = new Set(line.optionIds);
  const allOptions = product.groups.flatMap((g) => g.options);
  const options = allOptions.filter((o) => chosen.has(o.id));
  const unitPricePence = product.pricePence + options.reduce((n, o) => n + o.priceDeltaPence, 0);
  const lineTotalPence = unitPricePence * line.quantity;

  let problem: LineProblem | null = null;
  if (!product.isAvailable) {
    problem = { code: 'sold_out', message: `${product.name} is sold out.` };
  } else if (options.length !== chosen.size) {
    problem = { code: 'invalid_options', message: 'Some of the chosen options don’t belong to this item.' };
  } else if (options.some((o) => !o.isAvailable)) {
    const names = options.filter((o) => !o.isAvailable).map((o) => o.name);
    problem = { code: 'option_not_available', message: `No longer available: ${names.join(', ')}.` };
  } else {
    for (const g of product.groups) {
      const n = g.options.filter((o) => chosen.has(o.id)).length;
      if (n < g.minSelect || n > g.maxSelect) {
        problem = { code: 'invalid_options', message: `Choose again for “${g.name}”.` };
        break;
      }
    }
  }

  return {
    productId: product.id,
    name: product.name,
    brand: product.brand,
    options: options.map(({ id, name, priceDeltaPence }) => ({ id, name, priceDeltaPence })),
    optionIds: line.optionIds,
    quantity: line.quantity,
    unitPricePence,
    lineTotalPence,
    discountPence: 0,
    vatPence: vatIncluded(lineTotalPence, product.vatRateBps),
    problem,
  };
}
