import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dishesOf } from "@/lib/dish-search";
import type { StorefrontMenu, StorefrontProduct } from "@/lib/storefront-types";
import { DishSearch } from "./DishSearch";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

const dish = (name: string, over: Partial<StorefrontProduct> = {}): StorefrontProduct => ({
  id: name, name, description: "", pricePence: 600, allergens: [], diets: [], spice: [], picture: null, photo: null, isAvailable: true, optionGroups: [], ...over,
});
const menu: StorefrontMenu = {
  brand: { slug: "smoky", name: "Smoky", description: "", primaryColor: "#b3261e", picture: null, photo: null },
  categories: [{ id: "c", name: "Mains", products: [
    dish("Chicken Burger", { allergens: ["milk"], diets: ["halal"], pricePence: 900 }),
    dish("Bean Burger", { diets: ["vegetarian", "vegan"], optionGroups: [{ id: "g", name: "Extras", minSelect: 0, maxSelect: 1, options: [{ id: "o", name: "Cheese", priceDeltaPence: 50, allergens: ["milk"] }] }] }),
  ] }],
};
const show = (own = false) =>
  render(
    <DishSearch locationSlug="k" {...(own ? { menu, kitchenName: "Test Kitchen" } : { dishes: dishesOf(menu) })} popular={["Bean Burger"]} place="Test Kitchen">
      <p>The usual page</p>
    </DishSearch>,
  );
const type = (value: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("DishSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView = vi.fn();
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { if (this.open) { this.open = false; this.dispatchEvent(new Event("close")); } };
  });
  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState(null, "", "/");
  });

  it("shows the page until someone types, then the dishes and how many, linked to their menu", () => {
    show();
    expect(screen.getByText("The usual page")).toBeTruthy();
    type("chicken");
    expect(screen.queryByText("The usual page")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("1 dish");
    expect(screen.getByRole("link", { name: /Chicken Burger/ }).getAttribute("href")).toBe("/order/k/smoky#dish-Chicken Burger");
    press("Clear the search");
    expect(screen.getByText("The usual page")).toBeTruthy();
  });

  it("keeps the search in the address, and starts from it", () => {
    const { unmount } = show();
    type("burger");
    press("Vegan");
    act(() => void vi.advanceTimersByTime(400));
    expect(window.location.search).toBe("?q=burger&diet=vegan");
    unmount();
    show();
    expect(screen.getByRole("button", { name: "Vegan" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("1 dish");
  });

  it("a link to one dish on a brand's page scrolls to it; an earlier search doesn't hide it", () => {
    window.history.replaceState(null, "", "/order/k/smoky#dish-1");
    render(<DishSearch locationSlug="k" menu={menu} popular={[]} place="Smoky"><p id="dish-1">The dish</p></DishSearch>);
    type("chicken");
    act(() => void vi.advanceTimersToNextFrame());
    act(() => void vi.advanceTimersToNextFrame());
    expect(screen.getByText("The dish")).toBeTruthy();
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(screen.getByText("The dish"));
  });

  it("nothing found: says so, and offers popular dishes", () => {
    show();
    type("sushi");
    expect(screen.getByRole("status").textContent).toBe("No dishes found");
    expect(within(screen.getByRole("region", { name: "Popular here" })).getByText("Bean Burger")).toBeTruthy();
    press("Clear everything");
    expect(screen.getByText("The usual page")).toBeTruthy();
  });

  it("the filter window counts along; leaving out an allergen warns about choices that add it", () => {
    show();
    press("Filters");
    const dialog = within(screen.getByRole("dialog", { name: "Filters" }));
    fireEvent.click(dialog.getByRole("checkbox", { name: "No milk", hidden: true }));
    fireEvent.click(dialog.getByRole("button", { name: "Show 1 dish" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(screen.getByText("Some choices contain milk.")).toBeTruthy();
    expect(screen.getByText(/traces are possible/)).toBeTruthy();
  });

  it("on a brand's page the results go straight in the basket, and the search can go on in the whole kitchen", () => {
    show(true);
    type("bean");
    expect(screen.getByRole("button", { name: /Bean Burger/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Search every brand here" }).getAttribute("href")).toBe("/order/k?q=bean");
  });
});
