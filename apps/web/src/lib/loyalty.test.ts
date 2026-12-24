import { describe, expect, it } from "vitest";
import { accountPoints, loyaltyExample, ordinal, pointsText, rewardMessages, takenOff, takenOffOrder, toLoyaltyForm, toLoyaltyRules, type RewardsView } from "./loyalty";
import type { PricedBasket } from "./storefront-types";

const RULES = { isActive: true, pointsPerPound: 10, rewardPoints: 100, rewardPence: 50, birthdayPercent: 10, birthdayDaysAround: 1, nthOrder: 5, nthOrderPercent: 5 };
const view: RewardsView = { pointsPerPound: 10, rewardPoints: 100, rewardPence: 50, balance: 40, offer: null, nthOrder: { every: 5, percent: 5, ordersToGo: 3 }, birthdayPercent: 10 };

describe("loyalty wording", () => {
  it("counts in plain words", () => {
    expect([1, 0, 1250, -40].map(pointsText)).toEqual(["1 point", "0 points", "1,250 points", "-40 points"]);
    expect([2, 3, 5, 11, 12, 21, 100].map(ordinal)).toEqual(["2nd", "3rd", "5th", "11th", "12th", "21st", "100th"]);
  });

  it("says what is waiting and what is next", () => {
    expect(rewardMessages(view, true)).toEqual(["60 points to go for £0.50 off.", "2 more orders, and the one after gets 5% off."]);
    expect(rewardMessages({ ...view, balance: 250, nthOrder: { every: 5, percent: 5, ordersToGo: 2 } }, false)).toEqual([
      "You can use 200 points at checkout for £1.00 off.",
      "1 more order, and the one after gets 5% off.",
      "Add your birthday below to get 10% off around it.",
    ]);
    const next = { every: 5, percent: 5, ordersToGo: 1 };
    expect(rewardMessages({ ...view, offer: { kind: "nth_order", percent: 5 }, nthOrder: next }, true)[1]).toBe("Your next order gets 5% off, like every 5th one.");
    expect(rewardMessages({ ...view, balance: -30, offer: { kind: "birthday", percent: 10 }, nthOrder: next }, true)).toEqual([
      "Happy birthday! Your next order gets 10% off.",
      expect.stringMatching(/^You’re below zero/),
    ]);
  });

  it("promises rewards to newcomers only while they are switched on", () => {
    const texts = (...args: Parameters<typeof accountPoints>) => accountPoints(...args).map((p) => p.text);
    const perks = { pointsPerPound: 10, birthdayPercent: 10, nthOrder: { every: 5, percent: 5 } };
    expect(texts(perks, "sign-up")).toEqual(["Earn points on every order", "A birthday treat every year", "Something extra on every 5th order"]);
    expect(texts(perks, "sign-in")).toEqual(["Earn points on every order", "Check out faster", "See your past orders"]);
    expect(texts({ ...perks, birthdayPercent: null, nthOrder: null }, "sign-up")).toEqual(["Earn points on every order", "Check out faster", "See your past orders"]);
    expect(texts(null, "sign-up")).toEqual(["Check out faster", "See your past orders"]);
  });

  it("lists what was taken off, without saying which reward on a placed order", () => {
    const basket = { discount: { code: "TEN", problem: null }, discountPence: 100, offer: { kind: "birthday", percent: 10, amountPence: 90 }, points: { used: 200, amountPence: 100 } };
    expect(takenOff(basket as PricedBasket).map((t) => t.label)).toEqual(["Discount (TEN)", "Birthday offer (10%)", "200 points"]);
    expect(takenOff({ ...basket, discountPence: 0, offer: null, points: null } as PricedBasket)).toEqual([]);
    expect(takenOffOrder({ discount: null, rewardsPence: 190 })).toEqual([{ label: "Rewards", amountPence: 190 }]);
  });
});

describe("loyalty form", () => {
  it("reads back what it shows", () => {
    expect(toLoyaltyRules(toLoyaltyForm(RULES), true)).toEqual(RULES);
    expect(loyaltyExample(RULES)).toBe("Someone who spends £10.00 earns 100 points, worth £0.50. That gives back 5% of what they spend.");
  });

  it("never turns a typing mistake into 'off'", () => {
    const form = { ...toLoyaltyForm(RULES), birthdayPercent: "ten", nthOrderPercent: "", rewardPounds: "x" };
    expect(toLoyaltyRules(form, true)).toMatchObject({ birthdayPercent: -1, nthOrderPercent: -1, rewardPence: -1 });
    expect(toLoyaltyRules({ ...form, birthdayPercent: "12 %" }, true).birthdayPercent).toBe(12);
  });
});
