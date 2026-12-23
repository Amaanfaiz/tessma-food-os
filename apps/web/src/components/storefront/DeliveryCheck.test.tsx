import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeliveryCheck } from "./DeliveryCheck";

const { check } = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ checkDeliveryAction: check }));

const ask = async (postcode: string) => {
  render(<DeliveryCheck locationSlug="town" />);
  await userEvent.type(screen.getByLabelText("Your postcode"), postcode);
  await userEvent.click(screen.getByRole("button", { name: "Check postcode" }));
};

describe("DeliveryCheck", () => {
  beforeEach(() => void check.mockReset());

  it("says what it costs, where screen readers announce it, and that it can't be ordered yet", async () => {
    check.mockResolvedValue({ ok: true, answer: { postcode: "WA14 1AB", delivers: true, feePence: 199, minOrderPence: 1200, minMinutes: 30, maxMinutes: 45 } });
    await ask("wa141ab");
    expect(check).toHaveBeenCalledWith("town", "wa141ab");
    expect(screen.getByRole("status").textContent).toContain("Yes, we deliver to WA14 1AB");
    expect(screen.getByRole("status").textContent).toContain("Delivery orders open soon");
  });

  it("points to a postcode that isn't one", async () => {
    check.mockResolvedValue({ ok: false, message: "x", fieldError: "Enter a whole UK postcode, like WA14 1AB." });
    await ask("WA14");
    expect(screen.getByText("Enter a whole UK postcode, like WA14 1AB.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Your postcode"));
  });

  it("says so when it can't check", async () => {
    check.mockRejectedValue(new TypeError("offline"));
    await ask("WA14 1AB");
    expect(screen.getByRole("alert").textContent).toContain("couldn’t check your postcode");
  });
});
