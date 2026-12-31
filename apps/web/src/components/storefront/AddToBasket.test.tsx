import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { StorefrontProduct } from "@/lib/storefront-types";
import { AddToBasket } from "./AddToBasket";

const brand = { slug: "b", name: "Brand", description: "", primaryColor: "#b3261e", picture: null, photo: null };
const FRIES: StorefrontProduct = { id: "f", name: "Fries", description: "", pricePence: 300, allergens: [], diets: [], spice: [], picture: "fries", photo: null, isAvailable: true, optionGroups: [] };
const BURGER: StorefrontProduct = {
  ...FRIES,
  id: "g",
  name: "Burger",
  optionGroups: [
    { id: "extras", name: "Extras", minSelect: 0, maxSelect: 2, options: [{ id: "bacon", name: "Bacon", priceDeltaPence: 150, allergens: [] }, { id: "cheese", name: "Cheese", priceDeltaPence: 80, allergens: [] }] },
  ],
};
const show = (product: StorefrontProduct) => render(<AddToBasket locationSlug="k" brand={brand} product={product} />);
const stored = () => JSON.parse(window.localStorage.getItem("tessma.basket.v1.k") ?? "[]") as { quantity: number; optionIds: string[]; picture: string }[];
const count = () => within(screen.getByRole("group")).getByRole("status").textContent;
const press = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));

describe("AddToBasket", () => {
  beforeEach(() => {
    window.localStorage.clear();
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });

  it("Add becomes − 1 +, and the keyboard focus goes along", async () => {
    show(FRIES);
    await press("Add Fries");
    expect(count()).toBe("1");
    expect(screen.queryByRole("button", { name: "Add Fries" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Increase quantity of Fries" }));
    await press("Increase quantity of Fries");
    expect(count()).toBe("2");
    expect(stored()).toMatchObject([{ quantity: 2, picture: "fries" }]);
  });

  it("asks before the last one goes: no keeps it, yes takes it out of the basket", async () => {
    show(FRIES);
    await press("Add Fries");
    await press("Increase quantity of Fries");
    await press("Decrease quantity of Fries");
    expect(screen.queryByRole("dialog")).toBeNull(); // one is left: no need to ask
    expect(count()).toBe("1");

    await press("Decrease quantity of Fries");
    expect(screen.getByRole("dialog", { name: "Remove this item?" })).toBeTruthy();
    expect(stored()).toHaveLength(1);
    await press("No, keep it");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(count()).toBe("1");

    await press("Decrease quantity of Fries");
    await press("Yes, remove");
    expect(stored()).toEqual([]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add Fries" }));
  });

  it("+ on a dish with options starts from the last choice; − asks which one when they differ", async () => {
    show(BURGER);
    await press("Add Burger");
    await userEvent.click(screen.getByLabelText(/Bacon/));
    await press(/^Add 1/);
    await press("Increase quantity of Burger");
    expect(screen.getByLabelText<HTMLInputElement>(/Bacon/).checked).toBe(true);
    await press(/^Add 1/);
    expect(stored()).toMatchObject([{ quantity: 2, optionIds: ["bacon"] }]);

    await press("Increase quantity of Burger");
    await userEvent.click(screen.getByLabelText(/Bacon/));
    await press(/^Add 1/);
    expect(count()).toBe("3");
    await press("Decrease quantity of Burger");
    expect(screen.getByRole("dialog", { name: "Which one do you want to remove?" })).toBeTruthy();
    await press(/No extras/);
    expect(stored()).toMatchObject([{ quantity: 2, optionIds: ["bacon"] }]);
    expect(count()).toBe("2");
  });

  it("offers sides with the dish: only what is ticked is added, and not offered again", async () => {
    const side = (id: string, name: string, pricePence: number) => ({ id, name, pricePence, allergens: ["milk"], photo: null, picture: null });
    render(<AddToBasket locationSlug="k" brand={brand} product={BURGER} suggestions={[side("s1", "Slaw", 250), side("s2", "Cola", 150)]} />);
    await press("Add Burger");
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Slaw/ }).checked).toBe(false);
    await userEvent.click(screen.getByRole("checkbox", { name: /Slaw.*Contains Milk/ }));
    await press("Add 2 · £5.50");
    expect(stored()).toMatchObject([{ name: "Burger", quantity: 1 }, { name: "Slaw", quantity: 1, brandName: "Brand" }]);
    await press("Increase quantity of Burger");
    expect(screen.queryByRole("checkbox", { name: /Slaw/ })).toBeNull();
    expect(screen.getByRole("checkbox", { name: /Cola/ })).toBeTruthy();
  });

  it("shows the allergens of a choice, and a second pick replaces the first where only one is allowed", async () => {
    const option = (name: string, allergens: string[]) => ({ id: name, name, priceDeltaPence: 0, allergens });
    show({ ...BURGER, optionGroups: [{ id: "dip", name: "Dip", minSelect: 0, maxSelect: 1, options: [option("Garlic mayo", ["eggs", "mustard"]), option("Ketchup", [])] }] });
    await press("Add Burger");
    const mayo = screen.getByRole<HTMLInputElement>("checkbox", { name: /Garlic mayo.*Contains Eggs, Mustard/ });
    const ketchup = screen.getByRole<HTMLInputElement>("checkbox", { name: "Ketchup" });
    await userEvent.click(mayo);
    await userEvent.click(ketchup);
    expect([mayo.checked, ketchup.checked]).toEqual([false, true]);
    await userEvent.click(ketchup);
    expect(ketchup.checked).toBe(false);
  });

  it("stops at the most of one dish", async () => {
    window.localStorage.setItem(
      "tessma.basket.v1.k",
      JSON.stringify([{ productId: "f", name: "Fries", optionIds: [], optionNames: [], quantity: 20, brandSlug: "b", brandName: "Brand", brandColor: "#b3261e", estimatePence: 300 }]),
    );
    show(FRIES);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Increase quantity of Fries" }).disabled).toBe(true);
  });
});
