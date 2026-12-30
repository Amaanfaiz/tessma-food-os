import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BasketView } from "./BasketView";
import { OrdersOffNote } from "./OrdersOffNote";

const { priceBasket } = vi.hoisted(() => ({ priceBasket: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ priceBasketAction: priceBasket }));

const item = (productId: string, name: string, brand: string) => ({
  productId, name, optionIds: [], optionNames: [], quantity: 1, brandSlug: brand, brandName: `Brand ${brand}`, brandColor: "#000000", estimatePence: 300,
});
const FRIES = item("00000000-0000-7000-8000-000000000001", "Fries", "a");
const STEW = item("00000000-0000-7000-8000-000000000002", "Stew", "b");
const show = () => render(<BasketView locationSlug="demo" locationName="Demo Kitchen" />);
const fill = (...items: object[]) => window.localStorage.setItem("tessma.basket.v1.demo", JSON.stringify(items));

describe("BasketView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("says what to do when the basket is empty", () => {
    show();
    expect(screen.getByRole("heading", { name: "Your basket is empty" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Go to checkout" })).toBeNull();
  });

  it("shows each dish's photo or drawing, and works for a basket from before they were kept", () => {
    priceBasket.mockReturnValue(new Promise(() => {}));
    fill({ ...FRIES, picture: "fries" }, { ...STEW, photo: "lamb_biryani" }, item("00000000-0000-7000-8000-000000000003", "Soup", "b"));
    const { container } = show();
    expect([...container.querySelectorAll("img")].map((i) => i.getAttribute("src"))).toEqual(["/pictures/food/fries.svg", "/photos/lamb_biryani-1600.webp"]);
    expect(screen.getByRole("heading", { name: "Soup" })).toBeTruthy();
  });

  it("keeps the basket but offers no checkout while the kitchen takes no orders", async () => {
    fill(FRIES);
    priceBasket.mockResolvedValue({
      ok: true,
      basket: { lines: [{ lineTotalPence: 300, problem: null }], subtotalPence: 300, discount: null, discountPence: 0, offer: null, points: null, pointsToEarn: 0, totalPence: 300, vatPence: 50, canCheckout: true },
    });
    render(<BasketView locationSlug="demo" locationName="Demo Kitchen" offNote={<OrdersOffNote location={{ ordersOff: { until: null }, timeZone: "Europe/London" }} basket />} />);
    expect(await screen.findByText("Not taking orders right now")).toBeTruthy();
    expect(screen.getByText("Please try again later. Your basket is saved on this device.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Fries" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Go to checkout" })).toBeNull();
  });

  it("groups dishes by brand, says which one is sold out, and stops the checkout", async () => {
    fill(FRIES, STEW);
    priceBasket.mockResolvedValue({
      ok: true,
      basket: {
        lines: [
          { lineTotalPence: 300, problem: null },
          { lineTotalPence: 300, problem: { code: "sold_out", message: "Stew is sold out." } },
        ],
        subtotalPence: 300, discount: null, discountPence: 0, offer: null, points: null, pointsToEarn: 0, totalPence: 300, vatPence: 50, canCheckout: false,
      },
    });
    show();
    expect(await screen.findByText("Stew is sold out. Remove it to continue.")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Brand b" }).textContent).toContain("Stew is sold out.");
    expect(screen.getByRole("region", { name: "Brand a" }).textContent).not.toContain("sold out");
    expect(screen.getByRole("alert").textContent).toBe("Remove the items marked above to continue.");
    expect(screen.queryByRole("link", { name: "Go to checkout" })).toBeNull();
  });

  it("uses a code, says why another doesn't work, and lets them take it off", async () => {
    fill(FRIES);
    priceBasket.mockImplementation(async (_slug: string, _lines: object[], code: string) => {
      const off = code === "TEN" ? 30 : 0;
      const discount = code ? { code, problem: off ? null : "This code isn’t valid." } : null;
      return {
        ok: true,
        basket: { lines: [{ lineTotalPence: 300, problem: null }], subtotalPence: 300, discount, discountPence: off, offer: null, points: null, pointsToEarn: 0, totalPence: 300 - off, vatPence: 50, canCheckout: true },
      };
    });
    show();
    const field = () => screen.getByLabelText("Discount code") as HTMLInputElement;
    await userEvent.type(field(), "nope{Enter}");
    await waitFor(() => expect(field().getAttribute("aria-invalid")).toBe("true"));
    expect(document.activeElement).toBe(field());
    expect(screen.getByRole("link", { name: "Go to checkout" })).toBeTruthy(); // a wrong code stops nobody

    await userEvent.clear(field());
    await userEvent.type(field(), " ten ");
    await userEvent.click(screen.getByRole("button", { name: "Use code" }));
    const remove = await screen.findByRole("button", { name: /^Remove ?code TEN$/ });
    expect(document.activeElement).toBe(remove);
    expect(screen.getByText("Discount (TEN)")).toBeTruthy();
    expect(screen.getByText("£2.70")).toBeTruthy();

    await userEvent.click(remove);
    await waitFor(() => expect(field().value).toBe(""));
    expect(document.activeElement).toBe(field());
    expect(screen.queryByText("Discount (TEN)")).toBeNull();
  });
});
