import { describe, expect, it } from "vitest";
import { afterSignIn, CUSTOMER_SIGN_UP_PATH, guestPath, withNext } from "./customer";

describe("where to go after signing in", () => {
  it("goes back to a checkout", () => {
    expect(afterSignIn("/order/altrincham/checkout")).toBe("/order/altrincham/checkout");
    expect(withNext(CUSTOMER_SIGN_UP_PATH, "/order/altrincham/checkout")).toBe("/account/sign-up?next=%2Forder%2Faltrincham%2Fcheckout");
  });

  it("goes back to a basket, where a code asked them to sign in", () => {
    expect(afterSignIn("/order/altrincham/basket")).toBe("/order/altrincham/basket");
    expect(afterSignIn("/order/altrincham/basket/x")).toBe("/account");
  });

  it("lets a guest carry on to the same checkout, or else to the kitchens", () => {
    expect(guestPath(afterSignIn("/order/altrincham/checkout"))).toBe("/order/altrincham/checkout");
    expect(guestPath(afterSignIn("https://evil.test"))).toBe("/order");
  });

  it("never leaves for anywhere else", () => {
    for (const bad of [
      undefined, null, ["/order/a/checkout"], "", "https://evil.test", "//evil.test/checkout", "/\\evil.test", "/order/../staff/checkout",
      "/order/a/checkout?x=//evil.test", "/order/a/checkout\n", "/staff", "javascript:alert(1)",
    ]) {
      expect(afterSignIn(bad)).toBe("/account");
    }
    expect(withNext(CUSTOMER_SIGN_UP_PATH, "/account")).toBe("/account/sign-up");
  });
});
