import { describe, expect, it } from "vitest";
import { consentText, dateText, offersText, VIEWS, type Consent } from "./customer-list";

const rules = { regularOrders: 3, regularDays: 90, newDays: 30, awayDays: 60 };

describe("customer list wording", () => {
  it("explains each list with the numbers the API uses", () => {
    const about = (key: string) => VIEWS.find((v) => v.key === key)?.about(rules);
    expect(about("regular")).toBe("3 or more orders in the last 90 days.");
    expect(about("new")).toBe("Made their account in the last 30 days.");
    expect(about("away")).toBe("Ordered before, but not in the last 60 days.");
  });

  it("says who agreed to what, and who stopped it", () => {
    const yes: Consent = { channel: "email", granted: true, wording: "", source: "sign_up", by: null, at: "" };
    expect(consentText(yes)).toBe("Said yes to email offers when signing up");
    expect(consentText({ ...yes, channel: "sms", granted: false, source: "account" })).toBe("Said no to text offers in their account");
    expect(consentText({ ...yes, granted: false, source: "staff", by: "Ada" })).toBe("Ada stopped email offers for them");
  });

  it("writes offers and dates on the kitchen's clock", () => {
    expect([{ email: true, sms: true }, { email: false, sms: true }, { email: false, sms: false }].map(offersText)).toEqual(["Email and Text", "Text", "No"]);
    expect(dateText("2026-07-01T23:30:00Z", "Europe/London")).toBe("2 Jul 2026");
  });
});
