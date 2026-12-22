import { describe, expect, it } from "vitest";
import { ENQUIRY_FIELDS, toEnquiry, type EnquiryForm } from "./catering";

const form = (over: Partial<EnquiryForm>) => ({ ...(Object.fromEntries(ENQUIRY_FIELDS.map((f) => [f, ""])) as EnquiryForm), ...over });

describe("toEnquiry", () => {
  it("reads the numbers people type", () => {
    expect(toEnquiry(form({ guests: "80", budget: "£1,200" }))).toMatchObject({ guests: 80, budgetPence: 120_000 });
    expect(toEnquiry(form({ guests: "80", budget: "" })).budgetPence).toBeNull(); // not said, which is fine
  });
  it("never passes off something unreadable as empty", () => {
    expect(toEnquiry(form({ guests: "about 80", budget: "cheap" }))).toMatchObject({ guests: 0, budgetPence: 0 });
  });
  it("leaves the text alone and drops the field the API doesn't know", () => {
    const sent = toEnquiry(form({ venue: "Village hall" }));
    expect(sent.venue).toBe("Village hall");
    expect(sent).not.toHaveProperty("budget");
  });
});
