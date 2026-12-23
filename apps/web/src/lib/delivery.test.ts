import { describe, expect, it } from "vitest";
import { answerText, termsText, toAreaForm, toAreaInput } from "./delivery";

const terms = { feePence: 199, minOrderPence: 1200, minMinutes: 30, maxMinutes: 45 };
const input = { name: "Near", postcodes: ["WA14", "WA15 1"], ...terms };
const area = { id: "a", ...input };

describe("delivery", () => {
  it("the form reads back what it shows", () => {
    expect(toAreaInput(toAreaForm(area))).toEqual(input);
    expect(toAreaInput({ ...toAreaForm(area), postcodes: " WA14,, M33 \n" }).postcodes).toEqual(["WA14", "M33"]);
  });

  it("never turns a typing mistake into free delivery", () => {
    expect(toAreaInput({ name: "", postcodes: "", feePence: "", minOrderPence: "x", minMinutes: "half", maxMinutes: "1.5" })).toEqual({
      name: "", postcodes: [], feePence: -1, minOrderPence: -1, minMinutes: -1, maxMinutes: -1,
    });
  });

  it("puts the terms in words", () => {
    expect(termsText(terms)).toBe("£1.99 delivery · from £12.00 · 30–45 minutes");
    expect(termsText({ feePence: 0, minOrderPence: 0, minMinutes: 30, maxMinutes: 30 })).toBe("Free delivery · about 30 minutes");
  });

  it("answers a postcode", () => {
    expect(answerText({ postcode: "WA14 1AB", delivers: true, ...terms })).toEqual({
      title: "Yes, we deliver to WA14 1AB",
      text: "£1.99 delivery for orders from £12.00. It takes 30–45 minutes.",
    });
    expect(answerText({ postcode: "M1 1AA", delivers: false, reason: "outside" }).title).toBe("Sorry, we don’t deliver to M1 1AA");
    expect(answerText({ postcode: "WA14 1AB", delivers: false, reason: "paused" }).title).toBe("Delivery is paused right now");
  });
});
