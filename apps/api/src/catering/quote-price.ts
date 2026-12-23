import type { CateringItemKind } from '../generated/prisma/enums.js';
import { vatIncluded } from '../storefront/basket-pricing.js';

export interface QuoteItem {
  kind: CateringItemKind;
  name: string;
  description: string;
  pricePence: number;
}
export interface QuoteLine {
  kind: CateringItemKind;
  name: string;
  description: string;
  unitPricePence: number;
  quantity: number;
  linePence: number;
}
export interface QuotePrice {
  guests: number;
  lines: QuoteLine[];
  /** What each guest adds. Fixed costs come on top. */
  perGuestPence: number;
  totalPence: number;
  vatRateBps: number;
  /** Inside the total. */
  vatPence: number;
  depositPercent: number;
  depositPence: number;
  balancePence: number;
}

/** The only place a quote is added up. Prices include VAT, as on the menus. */
export function priceQuote(guests: number, items: QuoteItem[], { vatRateBps, depositPercent }: { vatRateBps: number; depositPercent: number }): QuotePrice {
  const lines = items.map(({ kind, name, description, pricePence }) => {
    const quantity = kind === 'fixed' ? 1 : guests;
    return { kind, name, description, unitPricePence: pricePence, quantity, linePence: pricePence * quantity };
  });
  const totalPence = lines.reduce((n, l) => n + l.linePence, 0);
  return { guests, lines, totalPence, vatRateBps, vatPence: vatIncluded(totalPence, vatRateBps), depositPercent, ...split(totalPence, depositPercent), perGuestPence: perGuest(lines) };
}

export const perGuest = (lines: QuoteLine[]) => lines.filter((l) => l.kind !== 'fixed').reduce((n, l) => n + l.unitPricePence, 0);

function split(totalPence: number, depositPercent: number) {
  const depositPence = Math.round((totalPence * depositPercent) / 100);
  return { depositPence, balancePence: totalPence - depositPence };
}
