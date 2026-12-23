import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutView } from "./CheckoutView";

const { placeOrder, priceBasket, replace } = vi.hoisted(() => ({ placeOrder: vi.fn(), priceBasket: vi.fn(), replace: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ placeOrderAction: placeOrder, priceBasketAction: priceBasket }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));

const PRODUCT = "00000000-0000-7000-8000-000000000001";
const BASKET = "tessma.basket.v1.demo";
const SLOTS = { timeZone: "Europe/London", days: [{ date: "2026-12-15", slots: ["2026-12-15T16:00:00.000Z"] }] };
const show = (slots = SLOTS, customer: { name: string; phone: string | null } | null = null) =>
  render(<CheckoutView locationSlug="demo" locationName="Demo Kitchen" slots={slots} customer={customer} />);
const submit = async () => userEvent.click(await screen.findByRole("button", { name: /Place order/ }));
const keysSent = () => placeOrder.mock.calls.map(([, input]) => input.idempotencyKey);

describe("CheckoutView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem(
      BASKET,
      JSON.stringify([
        { productId: PRODUCT, optionIds: [], optionNames: [], quantity: 1, name: "Fries", brandSlug: "b", brandName: "B", brandColor: "#000000", estimatePence: 295 },
      ]),
    );
    const line = { name: "Fries", options: [], quantity: 1, lineTotalPence: 295 };
    priceBasket.mockResolvedValue({ ok: true, basket: { lines: [line], subtotalPence: 295, discount: null, discountPence: 0, offer: null, points: null, pointsToEarn: 0, totalPence: 295, vatPence: 49, canCheckout: true } });
  });

  it("says so when the kitchen has no collection times", () => {
    show({ timeZone: "Europe/London", days: [] });
    expect(screen.getByText(/isn’t taking orders right now/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Place order/ })).toBeNull();
  });

  it("fills in a signed-in customer's details, and offers a guest to sign in", async () => {
    const { unmount } = show(SLOTS, { name: "Sam Example", phone: "07700900123" });
    expect((await screen.findByLabelText<HTMLInputElement>("Name")).value).toBe("Sam Example");
    expect(screen.getByLabelText<HTMLInputElement>("Phone number").value).toBe("07700900123");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    unmount();
    show();
    expect((await screen.findByLabelText<HTMLInputElement>("Name")).value).toBe("");
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/account/sign-in?next=%2Forder%2Fdemo%2Fcheckout");
  });

  it("uses points when asked, without losing what was typed", async () => {
    const line = { name: "Fries", options: [], quantity: 1, lineTotalPence: 295 };
    priceBasket.mockImplementation(async (_slug: string, _lines: object[], _code: string, use: boolean) => ({
      ok: true,
      basket: {
        lines: [line], subtotalPence: 295, discount: null, discountPence: 0, offer: null, pointsToEarn: 24, vatPence: 41, canCheckout: true,
        points: { balance: 130, canUse: 100, canUsePence: 50, used: use ? 100 : 0, amountPence: use ? 50 : 0 },
        totalPence: use ? 245 : 295,
      },
    }));
    placeOrder.mockResolvedValue({ ok: true, orderId: "o1" });
    show();
    await userEvent.type(await screen.findByLabelText("Name"), "Sam");
    await userEvent.click(screen.getByRole("checkbox", { name: /Use 100 points/ }));
    expect(await screen.findByRole("button", { name: "Place order · £2.45" })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Sam");
    await submit();
    await waitFor(() => expect(placeOrder).toHaveBeenCalled());
    expect(placeOrder.mock.calls[0][1]).toMatchObject({ usePoints: true, expectedTotalPence: 245, name: "Sam" });
  });

  it("repeats the same key after a lost connection, then clears the basket (AC-04)", async () => {
    placeOrder.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ ok: true, orderId: "o1" });
    show();
    await submit();
    expect(await screen.findByText(/you won’t be charged twice/)).toBeTruthy();
    expect(window.localStorage.getItem(BASKET)).not.toBeNull();
    await submit();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/order/demo/orders/o1"));
    expect(keysSent()[1]).toBe(keysSent()[0]);
    expect(window.localStorage.getItem(BASKET)).toBeNull();
  });

  it("sends the code with the lower total, and forgets it once ordered", async () => {
    window.localStorage.setItem("tessma.discount.v1.demo", "TEN");
    const line = { name: "Fries", options: [], quantity: 1, lineTotalPence: 295 };
    priceBasket.mockResolvedValue({
      ok: true,
      basket: { lines: [line], subtotalPence: 295, discount: { code: "TEN", problem: null }, discountPence: 29, offer: null, points: null, pointsToEarn: 0, totalPence: 266, vatPence: 44, canCheckout: true },
    });
    placeOrder.mockResolvedValue({ ok: true, orderId: "o1" });
    show();
    await submit();
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(priceBasket.mock.calls[0][2]).toBe("TEN");
    expect(placeOrder.mock.calls[0][1]).toMatchObject({ discountCode: "TEN", expectedTotalPence: 266 });
    expect(window.localStorage.getItem("tessma.discount.v1.demo")).toBeNull();
  });

  it("starts a new checkout after a declined payment and keeps the basket (AC-03)", async () => {
    placeOrder.mockResolvedValue({ ok: false, code: "payment_failed", message: "The payment didn’t go through.", fieldErrors: {} });
    show();
    await submit();
    expect(await screen.findByText("The payment didn’t go through.")).toBeTruthy();
    expect(window.localStorage.getItem(BASKET)).not.toBeNull();
    await submit();
    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(2));
    expect(keysSent()[1]).not.toBe(keysSent()[0]);
  });
});
