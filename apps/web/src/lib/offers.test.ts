import { describe, expect, it } from "vitest";
import type { Discount } from "./discounts";
import { codeChoices, reachText, toOffer, whenText } from "./offers";

describe("offers", () => {
  it("says when it goes or went, by the kitchen's clock", () => {
    const at = "2027-06-01T16:00:00.000Z";
    expect(whenText({ status: "draft", sendAt: null, recipients: null }, "Europe/London")).toBe("Not planned yet");
    expect(whenText({ status: "scheduled", sendAt: at, recipients: null }, "Europe/London")).toMatch(/^Goes out .*17:00$/);
    expect(whenText({ status: "done", sendAt: at, recipients: 1200 }, "Europe/London")).toMatch(/^Prepared for 1,200 customers, .*17:00$/);
    expect(whenText({ status: "stopped", sendAt: at, recipients: 1 }, "Europe/London")).toMatch(/^Stopped after 1 customer, /);
  });

  it("counts everyone once", () => {
    expect(reachText({ email: 1100, sms: 20 })).toBe("1,120 customers: 1,100 by email, 20 by text");
  });

  it("offers only codes that work or will work, and the one already chosen", () => {
    const code = (id: string, status: Discount["status"]) => ({ id, code: id, status, kind: "percent", value: 10, minSpendPence: 0 }) as Discount;
    const all = [code("A", "active"), code("B", "scheduled"), code("C", "ended"), code("D", "off")];
    expect(codeChoices(all, "D").map((c) => c.label)).toEqual(["A: 10% off", "B: 10% off", "D: 10% off"]);
    expect(toOffer({ subject: "S", text: "a\r\nb", discountId: "" })).toEqual({ subject: "S", text: "a\nb", discountId: null });
  });
});
