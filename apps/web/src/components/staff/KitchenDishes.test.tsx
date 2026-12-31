import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KitchenDish, PriceRequest } from "@/lib/kitchen-dishes";
import { KitchenDishRow } from "./KitchenDishRow";
import { PriceRequests } from "./PriceRequests";

const actions = vi.hoisted(() => ({ setSoldOutAction: vi.fn(), askPriceAction: vi.fn(), withdrawPriceAction: vi.fn(), decidePriceAction: vi.fn() }));
vi.mock("@/app/staff/dish-actions", () => actions);

const dish: KitchenDish = { id: "d1", name: "Burger", photo: null, pricePence: 900, brandPricePence: 900, soldOut: false, soldOutEverywhere: false, next: null, asked: null, declined: null };
const row = (over: Partial<KitchenDish> = {}, pricing: "set" | "ask" | "view" = "ask") => render(<KitchenDishRow locationId="k1" dish={{ ...dish, ...over }} pricing={pricing} />);
const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const press = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const request: PriceRequest = {
  id: "r1", dish: "Burger", brand: "Cafe", kitchen: { id: "k1", name: "North" }, nowPence: 900, brandPricePence: 900, pricePence: 1050, by: "Mo", at: "2026-07-14T11:00:00.000Z", startsOn: "2026-07-15",
};

beforeEach(() => Object.values(actions).forEach((a) => a.mockReset()));

describe("a dish in one kitchen", () => {
  it("is marked sold out with one press, and says so when that failed", async () => {
    actions.setSoldOutAction.mockResolvedValueOnce({ ok: true }).mockRejectedValueOnce(new Error("offline"));
    row();
    await press("Mark sold out: Burger");
    expect(actions.setSoldOutAction).toHaveBeenCalledWith("k1", "d1", true);
    await press("Mark sold out: Burger");
    expect(await screen.findByText("No connection. Check the page and try again.")).toBeTruthy();
  });

  it("can’t be put back here when it is sold out everywhere", () => {
    row({ soldOutEverywhere: true });
    expect(screen.getByText("Sold out in every kitchen")).toBeTruthy();
    expect(button(/sold out|Back on/)).toBeNull();
  });

  it("asks for a price, keeps what was typed after a mistake, and closes once it is sent", async () => {
    actions.askPriceAction
      .mockResolvedValueOnce({ status: "error", message: "Check the highlighted fields.", fieldErrors: { price: "Enter the price." }, values: { price: "ten" }, attempt: 1 })
      .mockResolvedValueOnce({ status: "saved", attempt: 2 });
    row();
    await press("Change price: Burger");
    const box = () => screen.getByLabelText<HTMLInputElement>("New price in this kitchen (£)");
    expect(box().value).toBe("9.00");
    expect(button(/Use the brand/)).toBeNull();
    await press("Ask an admin");
    expect(await screen.findByText("Enter the price.")).toBeTruthy();
    expect(box().value).toBe("ten");
    await press("Ask an admin");
    await vi.waitFor(() => expect(screen.queryByLabelText("New price in this kitchen (£)")).toBeNull());
    expect(document.activeElement).toBe(button("Change price: Burger"));
  });

  it("goes back to the brand’s price, and an admin asks nobody", async () => {
    actions.askPriceAction.mockResolvedValueOnce({ status: "saved", attempt: 1 });
    row({ pricePence: 1050 }, "set");
    expect(screen.getByText(/brand price £9.00/)).toBeTruthy();
    await press("Change price: Burger");
    expect(button("Save price")).toBeTruthy();
    await press("Use the brand’s £9.00");
    expect((actions.askPriceAction.mock.calls[0][3] as FormData).get("use")).toBe("brand");
  });

  it("a brand manager marks it sold out, and only sees the price", () => {
    row({ asked: { pricePence: 1100, by: "Mo" } }, "view");
    expect(screen.getByText("Mo asked for £11.00.")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Mark sold out"]);
  });

  it("a question that is still open can be taken back", async () => {
    actions.withdrawPriceAction.mockResolvedValueOnce({ ok: false, message: "An admin has already answered." });
    row({ asked: { pricePence: 1100, by: "Mo" } });
    await press("Take it back: the new price of Burger");
    expect(await screen.findByText("An admin has already answered.")).toBeTruthy();
  });
});

describe("prices to approve", () => {
  it("shows old and new, and says what happened", async () => {
    actions.decidePriceAction.mockResolvedValue({ ok: true });
    render(<PriceRequests requests={[request]} />);
    expect(screen.getByRole("listitem").textContent).toContain("Now £9.00 →, new:  £10.50");
    await press("Yes, change the price of Burger");
    expect(actions.decidePriceAction).toHaveBeenLastCalledWith("r1", true);
    expect(screen.getByRole("status").textContent).toBe("Approved. Burger at North costs £10.50 from Wednesday 15 July 2026.");
    await press("No, keep the price of Burger");
    expect(actions.decidePriceAction).toHaveBeenLastCalledWith("r1", false);
    expect(screen.getByRole("status").textContent).toBe("Not approved. Burger at North stays £9.00.");
  });

  it("says so when there is nothing", () => {
    render(<PriceRequests requests={[]} />);
    expect(screen.getByText("Nothing is waiting for you.")).toBeTruthy();
  });
});
