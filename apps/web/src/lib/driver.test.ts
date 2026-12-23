import { describe, expect, it } from "vitest";
import { mapsLink, phoneLink } from "./driver";

describe("driver links", () => {
  it("the map gets the address, safely encoded, and nothing about the customer", () => {
    const url = new URL(mapsLink({ line1: "2 Example Road & Yard", line2: "Flat 3", city: "Testville", postcode: "WA14 1AB" }));
    expect(url.origin).toBe("https://www.google.com");
    expect(Object.fromEntries(url.searchParams)).toEqual({ api: "1", query: "2 Example Road & Yard, Testville, WA14 1AB" });
  });

  it("the phone link has digits only", () => {
    expect(phoneLink("07700 900-123")).toBe("tel:07700900123");
    expect(phoneLink("+44 (0)7700 900123")).toBe("tel:+4407700900123");
  });
});
