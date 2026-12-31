import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StorefrontMenu } from "@/lib/storefront-types";
import { TillScreen } from "./TillScreen";

const { placeOrder } = vi.hoisted(() => ({ placeOrder: vi.fn() }));
vi.mock("@/app/staff/till-actions", () => ({ placeTillOrderAction: placeOrder }));

const menu = (slug: string, dish: string, pricePence: number, isAvailable = true): StorefrontMenu => ({
  brand: { slug, name: slug.toUpperCase(), description: "", primaryColor: "#000000", picture: null, photo: null },
  categories: [{ id: `${slug}-c`, name: "Food", products: [{ id: `${slug}-p`, name: dish, description: "", pricePence, allergens: [], diets: [], spice: [], picture: null, photo: null, isAvailable, optionGroups: [] }] }],
});
const menus = [menu("one", "Fries", 300), menu("two", "Rice", 950)];
const press = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const choose = (name: string) => userEvent.click(screen.getByRole("radio", { name }));
const receipt = { ok: true, order: { id: "o1", reference: "ABC123", totalPence: 1250 } };

/** Fries of one brand and rice of the other: £12.50. */
async function fill() {
  await press(/^Fries/);
  await press("TWO");
  await press(/^Rice/);
}

describe("TillScreen", () => {
  beforeEach(() => void placeOrder.mockReset());

  it("takes an order of two brands for a table, in cash, and says the change", async () => {
    placeOrder.mockResolvedValue(receipt);
    render(<TillScreen locationId="loc" menus={menus} />);
    await fill();
    await userEvent.type(screen.getByLabelText("Table number"), "12");
    await userEvent.type(screen.getByLabelText("Cash received (optional)"), "10");
    expect(screen.getByText("That is £2.50 too little.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Paid £12.50, send" }).hasAttribute("disabled")).toBe(true);
    await press("£20.00");
    expect(screen.getByText("Change: £7.50")).toBeTruthy();
    await press("Paid £12.50, send");
    expect(await screen.findByText("ABC123")).toBeTruthy();
    expect(screen.getByText("Change: £7.50")).toBeTruthy();
    expect(placeOrder.mock.calls[0]).toMatchObject(["loc", { kind: "eat_in", table: "12", payment: "cash", expectedTotalPence: 1250, lines: [{ productId: "one-p" }, { productId: "two-p" }] }]);

    await press("New order");
    expect(screen.getByText("Tap a dish to start.")).toBeTruthy();
    expect((screen.getByLabelText("Table number") as HTMLInputElement).value).toBe("");
  });

  it("a phone order can be paid at pickup; the others can’t", async () => {
    placeOrder.mockResolvedValue(receipt);
    render(<TillScreen locationId="loc" menus={menus} />);
    await fill();
    expect(screen.queryByRole("radio", { name: "Pay at pickup" })).toBeNull();
    await choose("Phone");
    await choose("Pay at pickup");
    await choose("Takeaway");
    expect((screen.getByRole("radio", { name: "Cash" }) as HTMLInputElement).checked).toBe(true);
    await choose("Phone");
    await userEvent.type(screen.getByLabelText("Name"), "Test Customer");
    await userEvent.type(screen.getByLabelText("Phone number"), "07700 900123");
    await press("Send to the kitchen");
    expect(await screen.findByText("£12.50 to pay at pickup")).toBeTruthy();
    expect(placeOrder.mock.calls[0][1]).toMatchObject({ kind: "phone", name: "Test Customer", phone: "07700 900123", payment: "later" });
  });

  it("after a lost connection it sends the same order again, with everything still filled in", async () => {
    placeOrder.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(receipt);
    render(<TillScreen locationId="loc" menus={menus} />);
    await fill();
    await userEvent.type(screen.getByLabelText("Table number"), "4");
    await press("Paid £12.50, send");
    expect(await screen.findByText(/No connection/)).toBeTruthy();
    await press("Paid £12.50, send");
    await screen.findByText("ABC123");
    expect(placeOrder.mock.calls[1]).toEqual(placeOrder.mock.calls[0]);
  });

  it("points to missing fields, and to an order that did go through", async () => {
    placeOrder
      .mockResolvedValueOnce({ ok: false, code: "validation_failed", message: "Check it.", fieldErrors: { table: "Enter the table number.", allergies: "Write what the allergy is." } })
      .mockResolvedValueOnce({ ok: false, code: "already_ordered", message: "The order did go through.", orderId: "o9" });
    render(<TillScreen locationId="loc" menus={menus} />);
    await fill();
    await userEvent.click(screen.getByRole("checkbox", { name: "Someone has a food allergy" }));
    await press("Paid £12.50, send");
    expect(await screen.findByText("Enter the table number.")).toBeTruthy();
    expect(screen.getByText("Write what the allergy is.")).toBeTruthy();
    expect(placeOrder.mock.calls[0][1].allergies).toBe("");
    await press("Paid £12.50, send");
    expect((await screen.findByRole("link", { name: "Open that order" })).getAttribute("href")).toBe("/staff/orders/o9");
    await press("Start a new order");
    expect(screen.getByText("Tap a dish to start.")).toBeTruthy();
  });

  it("when the menu changes, the order shows the new price and what is gone", async () => {
    const { rerender } = render(<TillScreen locationId="loc" menus={menus} />);
    await fill();
    rerender(<TillScreen locationId="loc" menus={[menu("one", "Fries", 350), menu("two", "Rice", 950, false)]} />);
    expect(screen.getByText("Not available any more. Remove it.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Paid/ }).hasAttribute("disabled")).toBe(true);
    await press("Remove Rice");
    await waitFor(() => expect(screen.getByRole("button", { name: "Paid £3.50, send" }).hasAttribute("disabled")).toBe(false));
  });
});
