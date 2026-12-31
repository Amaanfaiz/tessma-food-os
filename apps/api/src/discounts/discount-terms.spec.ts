import { termsText, type DiscountTerms } from './discount-terms.js';

const code: DiscountTerms = { code: 'NEWYEAR', kind: 'percent', value: 15, minSpendPence: 0, firstDay: '2026-12-01', lastDay: null, fromMinute: null, untilMinute: null, maxUses: null, maxUsesPerCustomer: null, kitchens: [] };

describe('the terms of a code, in words', () => {
  it('says only what is limited', () => {
    expect(termsText(code, '2026-12-31')).toBe('Code NEWYEAR: 15% off your order.');
    expect(termsText({ ...code, kind: 'amount', value: 550, minSpendPence: 2000, lastDay: '2027-01-05' }, '2026-12-31')).toBe('Code NEWYEAR: £5.50 off orders from £20. Last day: 5 January 2027.');
  });

  it('says how often one customer can use it', () => {
    expect(termsText({ ...code, maxUsesPerCustomer: 1 }, '2026-12-31')).toBe('Code NEWYEAR: 15% off your order. You can use it once, when you are signed in.');
    expect(termsText({ ...code, maxUsesPerCustomer: 3 }, '2026-12-31')).toContain('You can use it 3 times, when you are signed in.');
  });

  it('names kitchens, hours, a start that is still to come, and how many can use it', () => {
    const all = { ...code, firstDay: '2027-01-01', lastDay: '2027-01-05', fromMinute: 1020, untilMinute: 1260, maxUses: 1000, kitchens: ['Altrincham', 'Riverside', 'Station Road'] };
    expect(termsText(all, '2026-12-31')).toBe(
      'Code NEWYEAR: 15% off your order. Only at Altrincham, Riverside and Station Road. Order between 17:00 and 21:00. From 1 January 2027 to 5 January 2027. For the first 1,000 orders.',
    );
    expect(termsText({ ...code, firstDay: '2027-01-01', kitchens: ['Altrincham'] }, '2026-12-31')).toBe('Code NEWYEAR: 15% off your order. Only at Altrincham. From 1 January 2027.');
  });
});
