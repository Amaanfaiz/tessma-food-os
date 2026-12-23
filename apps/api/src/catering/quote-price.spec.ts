import { priceQuote, type QuoteItem } from './quote-price.js';

const item = (kind: QuoteItem['kind'], pricePence: number): QuoteItem => ({ kind, name: kind, description: '', pricePence });
const rules = { vatRateBps: 2000, depositPercent: 30 };

describe('priceQuote', () => {
  it('counts guests for the package and extras per guest, and a fixed price once', () => {
    const price = priceQuote(40, [item('package', 1350), item('per_guest', 175), item('fixed', 3000)], rules);
    expect(price.lines.map((l) => [l.quantity, l.linePence])).toEqual([[40, 54_000], [40, 7000], [1, 3000]]);
    expect(price).toMatchObject({ perGuestPence: 1525, totalPence: 64_000, vatPence: 10_667, depositPence: 19_200, balancePence: 44_800 });
  });

  it('never loses a penny between deposit and balance, and can do without a deposit', () => {
    const odd = priceQuote(7, [item('package', 999)], { vatRateBps: 0, depositPercent: 33 });
    expect(odd.depositPence + odd.balancePence).toBe(odd.totalPence);
    expect(odd.vatPence).toBe(0);
    expect(priceQuote(7, [item('package', 999)], { ...rules, depositPercent: 0 })).toMatchObject({ depositPence: 0, balancePence: 6993 });
  });
});
