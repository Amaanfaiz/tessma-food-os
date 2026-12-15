import { beforeEach, describe, expect, it } from "vitest";
import { checkoutKey, forgetCheckoutKey, isSettled } from "./checkout-key";

describe("checkout key", () => {
  beforeEach(() => {
    for (const l of ["a", "b"]) forgetCheckoutKey(l);
  });

  it("stays the same until forgotten, and is separate per kitchen", () => {
    const key = checkoutKey("a");
    expect(checkoutKey("a")).toBe(key);
    expect(checkoutKey("b")).not.toBe(key);
    forgetCheckoutKey("a");
    expect(checkoutKey("a")).not.toBe(key);
  });

  it("replaces a damaged stored key", () => {
    window.localStorage.setItem("tessma.checkout.v1.a", "junk");
    expect(checkoutKey("a")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("an unknown outcome is never settled, so the key is kept for the retry", () => {
    for (const code of ["unreachable", "payment_unavailable", "internal_error", "unexpected_response", "validation_failed"]) {
      expect(isSettled(code)).toBe(false);
    }
    expect(isSettled("payment_failed")).toBe(true);
  });
});
