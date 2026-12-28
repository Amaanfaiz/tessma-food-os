import { describe, expect, it } from "vitest";
import { KINDS, preparedText, toMarketingRule, type MarketingRule } from "./marketing";

const limits = { oneInDays: 7, welcomeLateDays: 7, awayUntilDays: 365 };
const rule = (days: number) => ({ days }) as MarketingRule;

describe("marketing", () => {
  it("never guesses a number of days", () => {
    const form = { days: "", subject: "S", text: "a\r\nb", discountId: "" };
    expect(toMarketingRule(form, true)).toEqual({ isActive: true, days: null, subject: "S", text: "a\nb", discountId: null });
    expect(["3", "0", "-1", "2.5", "soon"].map((days) => toMarketingRule({ ...form, days }, false).days)).toEqual([3, 0, null, null, null]);
  });

  it("says when each message goes, and that nothing is sent", () => {
    expect([KINDS.birthday.about(rule(0), limits), KINDS.birthday.about(rule(1), limits)]).toEqual(["On a customer’s birthday, once a year.", "From 1 day before a customer’s birthday, once a year."]);
    expect([KINDS.welcome.about(rule(0), limits), KINDS.welcome.about(rule(2), limits)]).toEqual(["Right after someone makes an account, once.", "2 days after someone makes an account, once."]);
    expect([0, 1, 1200].map(preparedText)).toEqual(["Nothing new to prepare.", "1 message prepared. Nothing was sent.", "1,200 messages prepared. Nothing was sent."]);
  });
});
