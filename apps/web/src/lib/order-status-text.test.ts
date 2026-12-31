import { expect, it } from "vitest";
import { refundText } from "./order-status-text";

it("never promises a refund of money that was only held", () => {
  const text = (refunded: boolean, heldOnly?: boolean) => refundText({ reason: "sold_out", refunded, heldOnly }, "£10.95");
  expect(text(true)).toBe("We’ve refunded £10.95.");
  expect(text(false)).toBe("Your refund of £10.95 is on its way.");
  for (const refunded of [true, false]) expect(text(refunded, true)).not.toMatch(/refund/);
});
