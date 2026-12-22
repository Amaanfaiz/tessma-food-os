import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BasketView } from "./BasketView";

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

  it("groups dishes by brand, says which one is sold out, and stops the checkout", async () => {
    fill(FRIES, STEW);
    priceBasket.mockResolvedValue({
      ok: true,
      basket: {
        lines: [
          { lineTotalPence: 300, problem: null },
          { lineTotalPence: 300, problem: { code: "sold_out", message: "Stew is sold out." } },
        ],
        subtotalPence: 300, vatPence: 50, canCheckout: false,
      },
    });
    show();
    expect(await screen.findByText("Stew is sold out. Remove it to continue.")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Brand b" }).textContent).toContain("Stew is sold out.");
    expect(screen.getByRole("region", { name: "Brand a" }).textContent).not.toContain("sold out");
    expect(screen.getByRole("alert").textContent).toBe("Remove the items marked above to continue.");
    expect(screen.queryByRole("link", { name: "Go to checkout" })).toBeNull();
  });
});
