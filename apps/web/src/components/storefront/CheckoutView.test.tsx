import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionSlots } from "@/lib/storefront-types";
import { CheckoutView } from "./CheckoutView";

const { placeOrder, priceBasket, replace, refresh } = vi.hoisted(() => ({ refresh: vi.fn(), placeOrder: vi.fn(), priceBasket: vi.fn(), replace: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ placeOrderAction: placeOrder, priceBasketAction: priceBasket }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));

const PRODUCT = "00000000-0000-7000-8000-000000000001";
const BASKET = "tessma.basket.v1.demo";
const SLOTS: CollectionSlots = { timeZone: "Europe/London", ordersOff: null, busyMinutes: null, days: [{ date: "2026-12-15", slots: ["2026-12-15T16:00:00.000Z"] }] };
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
    show({ timeZone: "Europe/London", ordersOff: null, busyMinutes: null, days: [] });
    expect(screen.getByText(/isn’t taking orders right now/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Place order/ })).toBeNull();
  });

  it("says when to try again while the kitchen takes no orders, also when that starts during the checkout", async () => {
    const off = { ...SLOTS, ordersOff: { until: "2026-12-15T12:20:00.000Z" }, days: [] };
    placeOrder.mockResolvedValue({ ok: false, code: "orders_off", message: "Off", fieldErrors: {} });
    const { rerender } = show();
    await submit();
    expect(refresh).toHaveBeenCalled();
    rerender(<CheckoutView locationSlug="demo" locationName="Demo Kitchen" slots={off} customer={null} />);
    expect(screen.getByText("Please try again after 12:20. Your basket is saved on this device. You haven’t been charged.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Place order/ })).toBeNull();
    expect(window.localStorage.getItem(BASKET)).toContain("Fries");
  });

  it("says how long it takes only while the kitchen is busy", async () => {
    const { unmount } = show();
    await screen.findByLabelText("Name");
    expect(screen.queryByText(/The kitchen is busy/)).toBeNull();
    unmount();
    show({ ...SLOTS, busyMinutes: 35 });
    expect(await screen.findByText("The kitchen is busy: a new order takes about 35 minutes.")).toBeTruthy();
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

  it("packs nothing unless they ask for cutlery or napkins", async () => {
    placeOrder.mockResolvedValue({ ok: false, code: "payment_failed", message: "The payment didn’t go through.", fieldErrors: {} });
    show();
    await submit();
    await waitFor(() => expect(placeOrder.mock.calls[0][1]).toMatchObject({ cutlerySets: 0, napkins: false }));
    const more = screen.getByRole("button", { name: "Increase quantity of cutlery sets" });
    await userEvent.click(more);
    await userEvent.click(more);
    await userEvent.click(screen.getByRole("checkbox", { name: "Add napkins" }));
    await submit();
    await waitFor(() => expect(placeOrder.mock.calls[1][1]).toMatchObject({ cutlerySets: 2, napkins: true }));
  });

  it("sends an allergy only when there is one, and asks for it when it isn't written", async () => {
    placeOrder.mockResolvedValue({ ok: false, code: "validation_failed", message: "Check the highlighted fields.", fieldErrors: { allergies: "Write what the allergy is." } });
    show();
    await submit();
    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(1));
    expect(placeOrder.mock.calls[0][1].allergies).toBeUndefined();
    await userEvent.click(screen.getByRole("checkbox", { name: /has a food allergy/ }));
    await submit();
    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(2));
    expect(placeOrder.mock.calls[1][1].allergies).toBe("");
    const field = screen.getByLabelText("What are they allergic to?");
    await waitFor(() => expect(field.getAttribute("aria-invalid")).toBe("true"));
    await userEvent.type(field, "peanuts");
    await submit();
    await waitFor(() => expect(placeOrder.mock.calls[2][1].allergies).toBe("peanuts"));
  });

  it("opens the allergy box for someone who wrote about it in a dish's note, and sends that note", async () => {
    const [stored] = JSON.parse(window.localStorage.getItem(BASKET) ?? "[]");
    window.localStorage.setItem(BASKET, JSON.stringify([{ ...stored, note: "nut allergy" }]));
    placeOrder.mockResolvedValue({ ok: true, orderId: "o1" });
    show();
    await userEvent.type(await screen.findByLabelText("What are they allergic to?"), "nuts");
    expect(screen.getByText("Note: nut allergy")).toBeTruthy();
    await submit();
    await waitFor(() => expect(placeOrder.mock.calls[0][1]).toMatchObject({ allergies: "nuts", lines: [{ note: "nut allergy" }] }));
  });

  describe("delivery", () => {
    const line = { name: "Fries", options: [], quantity: 1, lineTotalPence: 295 };
    const quote = { postcode: "WA14 1AB", feePence: 199, travelMinutes: 10, windowMinutes: 15, problem: null as string | null };
    const answerWith = (delivery: typeof quote) =>
      priceBasket.mockImplementation(async (_slug: string, _lines: object[], _code: string, _points: boolean, postcode: string) => ({
        ok: true,
        basket: {
          lines: [line], subtotalPence: 295, discount: null, discountPence: 0, offer: null, points: null, pointsToEarn: 0, vatPence: 49,
          delivery: postcode ? delivery : null, totalPence: 295 + (postcode ? delivery.feePence : 0), canCheckout: !(postcode && delivery.problem),
        },
      }));
    const showDelivery = async () => {
      render(<CheckoutView locationSlug="demo" locationName="Demo Kitchen" slots={SLOTS} delivery="on" customer={null} />);
      await userEvent.click(await screen.findByRole("radio", { name: "Deliver it to me" }));
    };

    it("asks for a postcode first, then adds the fee and shows when it arrives", async () => {
      answerWith(quote);
      placeOrder.mockResolvedValue({ ok: true, orderId: "o1" });
      await showDelivery();
      expect(screen.queryByLabelText("Delivery time")).toBeNull();
      await submit();
      expect(screen.getByText("Enter a whole UK postcode, like WA14 1AB.")).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByLabelText("Postcode"));
      expect(placeOrder).not.toHaveBeenCalled();

      await userEvent.type(screen.getByLabelText("Postcode"), "wa14 1ab");
      expect(await screen.findByText("£1.99 delivery to WA14 1AB.")).toBeTruthy();
      expect(screen.getByLabelText("Delivery time").textContent).toBe("Tuesday 15 December, 16:10–16:25");
      expect(priceBasket.mock.calls.filter(([, , , , postcode]) => postcode)).toHaveLength(1); // not for every letter
      await userEvent.type(screen.getByLabelText("Address"), "2 Example Road");
      await userEvent.type(screen.getByLabelText("Town or city"), "Testville");
      await userEvent.click(screen.getByRole("button", { name: "Place order · £4.94" }));
      expect(placeOrder.mock.calls[0][1]).toMatchObject({
        collectionAt: SLOTS.days[0].slots[0], expectedTotalPence: 494, delivery: { line1: "2 Example Road", line2: "", city: "Testville", postcode: "wa14 1ab" },
      });
    });

    it("says why it can’t be delivered, and collecting still works", async () => {
      answerWith({ ...quote, feePence: 0, problem: "Sorry, we don’t deliver to M3 3AA." });
      placeOrder.mockResolvedValue({ ok: true, orderId: "o1" });
      await showDelivery();
      await userEvent.type(screen.getByLabelText("Postcode"), "M3 3AA");
      expect((await screen.findAllByText("Sorry, we don’t deliver to M3 3AA.")).length).toBeGreaterThan(0);
      expect(screen.getByRole("button", { name: /Place order/ }).hasAttribute("disabled")).toBe(true);
      await userEvent.click(screen.getByRole("radio", { name: "I’ll collect it" }));
      await submit();
      expect(placeOrder.mock.calls[0][1]).toMatchObject({ delivery: undefined, expectedTotalPence: 295 });
    });

    it("isn’t offered where a kitchen doesn’t deliver, or while it is paused", async () => {
      for (const delivery of ["none", "paused"] as const) {
        const { unmount } = render(<CheckoutView locationSlug="demo" locationName="Demo Kitchen" slots={SLOTS} delivery={delivery} customer={null} />);
        await screen.findByLabelText("Name");
        expect(screen.queryByRole("radio", { name: "Deliver it to me" })).toBeNull();
        expect(screen.queryByText("Delivery is paused right now.") !== null).toBe(delivery === "paused");
        unmount();
      }
    });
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
