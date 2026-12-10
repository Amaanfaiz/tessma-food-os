/**
 * Prices a basket from the catalogue: pure, no database, unit-tested. The server is the only
 * place a price is decided; whatever a browser shows is an estimate.
 *
 * Prices include VAT (UK consumer prices). The VAT inside a line is
 * round(lineTotal × rate / (100% + rate)), worked out per line in whole pence.
 */
export const MAX_QUANTITY = 20;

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
  lineTotalPence: number;
  vatPence: number;
  problem: LineProblem | null;
}

export interface PricedBasket {
  lines: PricedLine[];
  itemCount: number;
  subtotalPence: number;
  vatPence: number;
  canCheckout: boolean;
}

export function vatIncluded(grossPence: number, rateBps: number): number {
  return Math.round((grossPence * rateBps) / (10000 + rateBps));
}

export function priceBasket(input: BasketLineInput[], catalogue: Map<string, CatalogueProduct>): PricedBasket {
  const lines = input.map((line) => priceLine(line, catalogue.get(line.productId)));
  // Lines with a problem are shown (so the customer can see and remove them) but not charged.
  const ok = lines.filter((l) => l.problem === null);
  return {
    lines,
    itemCount: ok.reduce((n, l) => n + l.quantity, 0),
    subtotalPence: ok.reduce((n, l) => n + l.lineTotalPence, 0),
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
    vatPence: vatIncluded(lineTotalPence, product.vatRateBps),
    problem,
  };
}
