import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutView } from "./CheckoutView";

const m = vi.hoisted(() => ({ placeOrder: vi.fn(), priceBasket: vi.fn(), replace: vi.fn(), load: vi.fn(), submit: vi.fn(), createToken: vi.fn(), nextAction: vi.fn(), options: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ placeOrderAction: m.placeOrder, priceBasketAction: m.priceBasket }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: m.replace, refresh: vi.fn() }) }));
vi.mock("@stripe/stripe-js/pure", () => ({ loadStripe: m.load }));
vi.mock("@stripe/react-stripe-js", async () => {
  const { useEffect } = await import("react");
  const stripe = { createConfirmationToken: m.createToken, handleNextAction: m.nextAction };
  const elements = { submit: m.submit };
  return {
    Elements: ({ children, options }: { children: React.ReactNode; options: object }) => (m.options(options), children),
    PaymentElement: ({ onReady }: { onReady: () => void }) => {
      useEffect(() => onReady(), []); // eslint-disable-line react-hooks/exhaustive-deps
      return <p>Stripe’s card fields</p>;
    },
    useStripe: () => stripe,
    useElements: () => elements,
  };
});

const slots = { timeZone: "Europe/London", ordersOff: null, busyMinutes: null, days: [{ date: "2026-12-15", slots: ["2026-12-15T16:00:00.000Z"] }] };
const show = () => render(<CheckoutView locationSlug="demo" locationName="Demo Kitchen" slots={slots} customer={null} stripeKey="pk_test_made_up" />);
const press = async () => {
  await screen.findByText("Stripe’s card fields");
  const button = await screen.findByRole("button", { name: /Place order/ });
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  await userEvent.click(button);
};
const sent = () => m.placeOrder.mock.calls.map(([, order]) => order);

describe("checkout with a card", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    window.localStorage.clear();
    window.localStorage.setItem(
      "tessma.basket.v1.demo",
      JSON.stringify([
        { productId: "00000000-0000-7000-8000-000000000001", optionIds: [], optionNames: [], quantity: 1, name: "Fries", brandSlug: "b", brandName: "B", brandColor: "#000000", estimatePence: 295 },
      ]),
    );
    const line = { name: "Fries", options: [], quantity: 1, lineTotalPence: 295 };
    m.priceBasket.mockResolvedValue({ ok: true, basket: { lines: [line], subtotalPence: 295, discount: null, discountPence: 0, offer: null, points: null, pointsToEarn: 0, totalPence: 295, vatPence: 49, canCheckout: true } });
    m.load.mockResolvedValue({});
    m.submit.mockResolvedValue({});
    m.createToken.mockResolvedValue({ confirmationToken: { id: "ctoken_1" } });
    m.nextAction.mockResolvedValue({});
    m.placeOrder.mockResolvedValue({ ok: true, orderId: "o1" });
  });

  it("sends Stripe's token, and holds the money for the real total", async () => {
    show();
    expect(screen.queryByLabelText("Approve the payment")).toBeNull();
    await press();
    await waitFor(() => expect(m.replace).toHaveBeenCalledWith("/order/demo/orders/o1"));
    expect(sent()).toMatchObject([{ paymentToken: "ctoken_1" }]);
    expect(m.options).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 295, currency: "gbp", captureMethod: "manual", allowedPaymentMethodTypes: ["card"] }));
  });

  it("orders nothing while the card isn't right", async () => {
    m.submit.mockResolvedValue({ error: { message: "Your card number is incomplete." } });
    show();
    await press();
    expect(await screen.findByText("Your card number is incomplete.")).toBeTruthy();
    expect(m.placeOrder).not.toHaveBeenCalled();
  });

  it("asks the bank, then lets the server say how it went, with the same key", async () => {
    m.placeOrder.mockResolvedValueOnce({ ok: true, orderId: "o1", bankSecret: "pi_1_secret" });
    show();
    await press();
    await waitFor(() => expect(m.replace).toHaveBeenCalledWith("/order/demo/orders/o1"));
    expect(m.nextAction).toHaveBeenCalledWith({ clientSecret: "pi_1_secret" });
    const [first, second] = sent();
    expect(second).toEqual(first);
  });

  it("keeps the basket when the bank says no, or hasn't answered yet", async () => {
    m.placeOrder
      .mockResolvedValueOnce({ ok: true, orderId: "o1", bankSecret: "pi_1_secret" })
      .mockResolvedValueOnce({ ok: true, orderId: "o1", bankSecret: "pi_1_secret" })
      .mockResolvedValueOnce({ ok: false, code: "payment_failed", message: "The payment didn’t go through.", fieldErrors: {} });
    show();
    await press();
    expect(await screen.findByText(/Your bank hasn’t approved the payment yet/)).toBeTruthy();
    await press();
    expect(await screen.findByText("The payment didn’t go through.")).toBeTruthy();
    expect(new Set(sent().map((o) => o.idempotencyKey)).size).toBe(1);
    expect(m.replace).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("tessma.basket.v1.demo")).toContain("Fries");
  });

  it("can load the card form again when it didn't come", async () => {
    m.load.mockRejectedValueOnce(new Error("offline"));
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await press();
    await waitFor(() => expect(m.replace).toHaveBeenCalled());
  });
});
