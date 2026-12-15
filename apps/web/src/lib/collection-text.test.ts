// @vitest-environment node
import { describe, expect, it } from "vitest";
import { slotDay, slotTime } from "./collection-text";

describe("collection text", () => {
  it("uses the kitchen's clock", () => {
    expect(slotTime("2026-12-15T13:30:00.000Z", "Europe/London")).toBe("13:30");
    expect(slotTime("2026-07-01T13:30:00.000Z", "Europe/London")).toBe("14:30");
    expect(slotTime("2026-12-15T00:00:00.000Z", "Europe/London")).toBe("00:00");
    expect(slotDay("2026-12-15T13:30:00.000Z", "Europe/London")).toBe("Tuesday 15 December");
    expect(slotDay("2026-06-30T23:30:00.000Z", "Europe/London")).toBe("Wednesday 1 July");
  });
});
