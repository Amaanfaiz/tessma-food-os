import { describe, expect, it } from 'vitest';
import { discountOn, priceBasket, shareOut, vatIncluded, type CatalogueProduct } from './basket-pricing.js';

const burger: CatalogueProduct = {
  id: 'p1',
  name: 'Smash',
  pricePence: 895,
  vatRateBps: 2000,
  isAvailable: true,
  brand: { slug: 'bunmob', name: 'BUNMOB' },
  groups: [
    {
      id: 'size',
      name: 'Size',
      minSelect: 1,
      maxSelect: 1,
      options: [
        { id: 'reg', name: 'Regular', priceDeltaPence: 0, isAvailable: true },
        { id: 'lg', name: 'Large', priceDeltaPence: 150, isAvailable: true },
      ],
    },
    {
      id: 'extras',
      name: 'Extras',
      minSelect: 0,
      maxSelect: 1,
      options: [
        { id: 'bacon', name: 'Bacon', priceDeltaPence: 150, isAvailable: true },
        { id: 'egg', name: 'Egg', priceDeltaPence: 80, isAvailable: false },
        { id: 'cheese', name: 'Cheese', priceDeltaPence: 80, isAvailable: true },
      ],
    },
  ],
};
const water: CatalogueProduct = { id: 'p2', name: 'Water', pricePence: 100, vatRateBps: 0, isAvailable: true, brand: { slug: 'bch', name: 'BCH' }, groups: [] };
const catalogue = new Map([burger, water].map((p) => [p.id, p]));

describe('priceBasket', () => {
  it('prices options × quantity and adds up across brands, VAT per line', () => {
    const basket = priceBasket(
      [
        { productId: 'p1', optionIds: ['lg', 'bacon'], quantity: 2 }, // (895+150+150)×2 = 2390
        { productId: 'p2', optionIds: [], quantity: 3 }, // 300, zero rated
      ],
      catalogue,
    );
    expect(basket.lines.map((l) => [l.unitPricePence, l.lineTotalPence, l.vatPence, l.problem])).toEqual([
      [1195, 2390, 398, null],
      [100, 300, 0, null],
    ]);
    expect(basket).toMatchObject({ itemCount: 5, subtotalPence: 2690, vatPence: 398, canCheckout: true });
  });

  it('VAT included is a sixth at 20%, rounded to the penny', () => {
    expect(vatIncluded(1200, 2000)).toBe(200);
    expect(vatIncluded(895, 2000)).toBe(149); // 149.17
    expect(vatIncluded(1000, 0)).toBe(0);
  });

  it.each([
    ['missing required choice', ['bacon'], 'invalid_options'],
    ['two sizes', ['reg', 'lg'], 'invalid_options'],
    ['too many extras', ['reg', 'bacon', 'cheese'], 'invalid_options'],
    ['unavailable option', ['reg', 'egg'], 'option_not_available'],
    ['option from another product', ['reg', 'nope'], 'invalid_options'],
  ])('flags %s', (_, optionIds, code) => {
    const basket = priceBasket([{ productId: 'p1', optionIds, quantity: 1 }], catalogue);
    expect(basket.lines[0].problem?.code).toBe(code);
    expect(basket).toMatchObject({ itemCount: 0, subtotalPence: 0, canCheckout: false });
  });

  it('flags sold-out and vanished products but keeps the good lines priced', () => {
    const soldOut = new Map(catalogue).set('p1', { ...burger, isAvailable: false });
    const basket = priceBasket(
      [
        { productId: 'p1', optionIds: ['reg'], quantity: 1 },
        { productId: 'gone', optionIds: [], quantity: 1 },
        { productId: 'p2', optionIds: [], quantity: 1 },
      ],
      soldOut,
    );
    expect(basket.lines.map((l) => l.problem?.code ?? 'ok')).toEqual(['sold_out', 'not_available', 'ok']);
    expect(basket).toMatchObject({ itemCount: 1, subtotalPence: 100, canCheckout: false });
  });

  it('an empty basket cannot be checked out', () => {
    expect(priceBasket([], catalogue)).toEqual({
      lines: [], itemCount: 0, subtotalPence: 0, discount: null, discountPence: 0, offer: null, points: null, delivery: null, pointsToEarn: 0,
      totalPence: 0, vatPence: 0, canCheckout: false,
    });
  });
});

describe('delivery', () => {
  const one = [{ productId: 'p1', optionIds: ['reg'], quantity: 1 }]; // 895 at 20% VAT
  const to = (minOrderPence = 0, feePence = 199) => ({
    postcode: 'WA14 1AB',
    terms: { feePence, minOrderPence, vatRateBps: 2000, travelMinutes: 10, windowMinutes: 15 },
  });
  const tenPercent = { code: 'TEN', rule: { kind: 'percent' as const, value: 10, minSpendPence: 0 } };
  const rewards = { pointsPerPound: 10, offer: null, points: { balance: 100, rewardPoints: 100, rewardPence: 50, use: true } };

  it('adds the fee and its VAT after everything that is taken off, and it earns no points', () => {
    const basket = priceBasket(one, catalogue, tenPercent, rewards, to());
    expect(basket).toMatchObject({ subtotalPence: 895, discountPence: 89, totalPence: 955, vatPence: 126 + 33, pointsToEarn: 75, canCheckout: true }); // 895 - 89 - 50 = 756, + 199
    expect(basket.delivery).toEqual({ postcode: 'WA14 1AB', feePence: 199, travelMinutes: 10, windowMinutes: 15, problem: null });
    expect(priceBasket(one, catalogue, null, null, to(0, 0))).toMatchObject({ totalPence: 895, vatPence: 149, canCheckout: true });
  });

  it('counts the food after codes for the minimum, but points don’t lower it', () => {
    expect(priceBasket(one, catalogue, tenPercent, rewards, to(806))).toMatchObject({ canCheckout: true });
    const short = priceBasket(one, catalogue, tenPercent, rewards, to(807));
    expect(short.canCheckout).toBe(false);
    expect(short.delivery?.problem).toBe('Add £0.01 more for delivery. The minimum for WA14 1AB is £8.07.');
  });

  it('charges no fee where we don’t deliver, and can’t be ordered like that', () => {
    expect(priceBasket(one, catalogue, null, null, { postcode: 'M3 3AA', problem: 'No.' })).toMatchObject({ totalPence: 895, canCheckout: false, delivery: { feePence: 0, problem: 'No.' } });
  });
});

describe('discounts', () => {
  const two = [
    { productId: 'p1', optionIds: ['reg'], quantity: 1 }, // 895 at 20% VAT
    { productId: 'p2', optionIds: [], quantity: 1 }, // 100, zero rated
  ];
  const percent = (value: number, minSpendPence = 0) => ({ code: 'TEN', rule: { kind: 'percent' as const, value, minSpendPence } });

  it('is shared over the lines, and VAT is worked out on what is left', () => {
    const basket = priceBasket(two, catalogue, percent(10));
    expect(basket).toMatchObject({ subtotalPence: 995, discountPence: 99, totalPence: 896, discount: { code: 'TEN', problem: null } });
    expect(basket.lines.map((l) => [l.lineTotalPence, l.discountPence, l.vatPence])).toEqual([
      [895, 89, 134], // 806 / 6
      [100, 10, 0],
    ]);
    expect(basket.vatPence).toBe(134);
  });

  it('works from exactly the minimum spend, and says how much is missing below it', () => {
    expect(priceBasket(two, catalogue, percent(10, 995)).discountPence).toBe(99);
    expect(priceBasket(two, catalogue, percent(10, 996))).toMatchObject({
      discountPence: 0,
      totalPence: 995,
      vatPence: 149,
      canCheckout: true,
      discount: { problem: 'Add £0.01 more to use this code. It works from £9.96.' },
    });
  });

  it('counts only the dishes that can be ordered', () => {
    const lines = [...two, { productId: 'gone', optionIds: [], quantity: 5 }];
    expect(priceBasket(lines, catalogue, percent(10))).toMatchObject({ discountPence: 99, canCheckout: false });
  });

  it('a code that can’t be used takes nothing off and doesn’t stop the order', () => {
    const basket = priceBasket(two, catalogue, { code: 'OLD', problem: 'This code has ended.' });
    expect(basket).toMatchObject({ totalPence: 995, canCheckout: true, discount: { code: 'OLD', problem: 'This code has ended.' } });
  });

  it('rounds down and always leaves something to pay', () => {
    expect(discountOn(999, { kind: 'percent', value: 10 })).toBe(99);
    expect(discountOn(1, { kind: 'percent', value: 99 })).toBe(0);
    expect(discountOn(500, { kind: 'amount', value: 500 })).toBe(499);
    expect(discountOn(0, { kind: 'percent', value: 50 })).toBe(0);
  });

  it('shares always add up, and never exceed their line', () => {
    for (const totals of [[1, 1, 1], [895, 100, 0, 333], [1, 9999], [7, 7, 7, 7, 7, 7, 7]]) {
      const total = totals.reduce((n, t) => n + t, 0);
      for (let amount = 0; amount <= total; amount += Math.max(1, Math.floor(total / 97))) {
        const shares = shareOut(amount, totals);
        expect(shares.reduce((n, s) => n + s, 0)).toBe(amount);
        expect(shares.every((s, i) => s >= 0 && s <= totals[i])).toBe(true);
      }
    }
  });
});

describe('loyalty', () => {
  const two = [
    { productId: 'p1', optionIds: ['reg'], quantity: 2 }, // 1790 at 20% VAT
    { productId: 'p2', optionIds: [], quantity: 2 }, // 200, zero rated
  ];
  const points = (balance: number, use = true) => ({ balance, rewardPoints: 100, rewardPence: 50, use });
  const offer = { kind: 'nth_order' as const, percent: 5 };

  it('takes off code, then offer, then points, and shares it all over the lines', () => {
    const code = { code: 'TEN', rule: { kind: 'percent' as const, value: 10, minSpendPence: 0 } };
    const basket = priceBasket(two, catalogue, code, { pointsPerPound: 10, offer, points: points(250) });
    // 1990 − 199 = 1791; 5% of that = 89; 200 points = 100
    expect(basket).toMatchObject({
      discountPence: 199,
      offer: { ...offer, amountPence: 89 },
      points: { balance: 250, canUse: 200, canUsePence: 100, used: 200, amountPence: 100 },
      totalPence: 1602,
      pointsToEarn: 160,
    });
    expect(basket.lines.reduce((n, l) => n + l.discountPence, 0)).toBe(1990 - 1602);
    expect(basket.lines[0].vatPence).toBe(vatIncluded(1790 - basket.lines[0].discountPence, 2000));
  });

  it('only says what the points could do until the customer uses them', () => {
    const basket = priceBasket(two, catalogue, null, { pointsPerPound: 10, offer: null, points: points(250, false) });
    expect(basket).toMatchObject({ totalPence: 1990, points: { canUse: 200, canUsePence: 100, used: 0, amountPence: 0 } });
  });

  it.each([
    ['too few points', 99, 0, 1990],
    ['a balance below zero', -40, 0, 1990],
    ['more points than the price: something is left to pay', 1_000_000, 3900, 40],
  ])('%s', (_, balance, used, totalPence) => {
    expect(priceBasket(two, catalogue, null, { pointsPerPound: 10, offer: null, points: points(balance) })).toMatchObject({ points: { used }, totalPence });
  });

  it('tells a guest what they would earn, and an empty basket earns nothing', () => {
    expect(priceBasket(two, catalogue, null, { pointsPerPound: 10, offer: null, points: null })).toMatchObject({ points: null, pointsToEarn: 199 });
    expect(priceBasket([], catalogue, null, { pointsPerPound: 10, offer, points: points(500) })).toMatchObject({ offer: null, points: { canUse: 0 }, pointsToEarn: 0, totalPence: 0 });
  });
});
