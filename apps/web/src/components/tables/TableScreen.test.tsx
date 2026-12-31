import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StorefrontMenu } from "@/lib/storefront-types";
import { sittingFor, type BillRound, type TableBill, type TableDetail } from "@/lib/tables";
import { FloorList } from "./FloorList";
import { TableScreen } from "./TableScreen";

const { sendRound, payBill, step } = vi.hoisted(() => ({ sendRound: vi.fn(), payBill: vi.fn(), step: vi.fn() }));
vi.mock("@/app/staff/table-actions", () => ({ sendRoundAction: sendRound, payBillAction: payBill }));
vi.mock("@/app/staff/order-actions", () => ({ orderStepAction: step }));

const NOW = "2026-12-15T12:30:00.000Z";
const menus: StorefrontMenu[] = [
  {
    brand: { slug: "one", name: "ONE", description: "", primaryColor: "#000000", picture: null, photo: null },
    categories: [{ id: "c", name: "Food", products: [{ id: "p", name: "Fries", description: "", pricePence: 300, allergens: [], diets: [], spice: [], picture: null, photo: null, isAvailable: true, optionGroups: [] }] }],
  },
];
const round = (over: Partial<BillRound> = {}): BillRound => ({
  id: "o1",
  reference: "AAA111",
  status: "ready",
  sentAt: "2026-12-15T12:05:00.000Z",
  by: "Sam",
  allergies: null,
  totalPence: 950,
  lines: [{ id: "l1", name: "Rice", brandName: "TWO", options: ["Large"], quantity: 1, note: "no onions", lineTotalPence: 950 }],
  ...over,
});
const bill = (rounds = [round()], totalPence = 950, id = "b1"): TableBill => ({ id, openedAt: "2026-12-15T12:05:00.000Z", totalPence, vatPence: 158, rounds });
const detail = (b: TableBill | null): TableDetail => ({ now: NOW, location: { id: "loc", name: "Main", timeZone: "Europe/London" }, table: { id: "t4", label: "4", seats: 2, isActive: true }, bill: b });
const show = (b: TableBill | null) => {
  const view = render(<TableScreen detail={detail(b)} menus={menus} />);
  return (next: TableBill | null) => view.rerender(<TableScreen detail={detail(next)} menus={menus} />);
};
const press = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));

describe("TableScreen", () => {
  beforeEach(() => [sendRound, payBill, step].forEach((f) => f.mockReset()));

  it("a free table starts with the menu; after sending, the bill is there", async () => {
    sendRound.mockResolvedValue({ ok: true, order: { id: "o1", reference: "AAA111", totalPence: 300 } });
    const update = show(null);
    expect(screen.getByRole("button", { name: "Send to the kitchen" }).hasAttribute("disabled")).toBe(true);
    await press(/^Fries/);
    expect(screen.getByRole("link", { name: "Check and send · 1 · £3.00" }).getAttribute("href")).toBe("#new-dishes");
    await press("Send to the kitchen");
    expect(sendRound.mock.calls[0]).toMatchObject(["loc", "t4", { billId: null, expectedTotalPence: 300, lines: [{ productId: "p", quantity: 1 }] }]);
    update(bill());
    expect(screen.getByText("Sent to the kitchen: AAA111.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ordered so far" })).toBeTruthy();
  });

  it("adding to a bill: an allergy said before is filled in again", async () => {
    sendRound.mockResolvedValue({ ok: true, order: { id: "o2", reference: "BBB222", totalPence: 300 } });
    show(bill([round({ allergies: "peanuts" }), round({ id: "o2", allergies: "milk", status: "cancelled" })]));
    await press("Add dishes");
    expect(screen.getByText("Adding to the bill: £9.50 so far")).toBeTruthy();
    expect((screen.getByLabelText("What are they allergic to?") as HTMLInputElement).value).toBe("peanuts");
    await press(/^Fries/);
    await press("Send to the kitchen");
    expect(sendRound.mock.calls[0][2]).toMatchObject({ billId: "b1", allergies: "peanuts" });
  });

  it("when the table has changed nothing is sent for other guests until the waiter has seen it", async () => {
    sendRound.mockResolvedValueOnce({ ok: false, code: "table_changed", message: "This table has been paid in the meantime." }).mockResolvedValueOnce({ ok: true, order: { id: "o2", reference: "BBB222", totalPence: 300 } });
    const update = show(bill());
    await press("Add dishes");
    await press(/^Fries/);
    update(null); // the page refreshed by itself: the order is still for the first guests
    await press("Send to the kitchen");
    expect(sendRound.mock.calls[0][2].billId).toBe("b1");
    expect(await screen.findByText("This table has been paid in the meantime.")).toBeTruthy();
    await press("Send to the kitchen");
    expect(sendRound.mock.calls[1][2]).toMatchObject({ billId: null, lines: [{ productId: "p" }] });
  });

  it("after a lost connection the same order is sent again", async () => {
    sendRound.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ok: true, order: { id: "o1", reference: "AAA111", totalPence: 300 } });
    show(null);
    await press(/^Fries/);
    await press("Send to the kitchen");
    expect(await screen.findByText(/No connection/)).toBeTruthy();
    await press("Send to the kitchen");
    expect(sendRound.mock.calls[1]).toEqual(sendRound.mock.calls[0]);
  });

  it("shows each order with its dishes, and marks one as served", async () => {
    step.mockResolvedValueOnce({ ok: false, message: "This order was cancelled." });
    show(bill([round(), round({ id: "o2", reference: "BBB222", status: "preparing" })], 1900));
    const [first, second] = screen.getAllByRole("listitem").filter((li) => within(li).queryByRole("heading"));
    expect(first.textContent).toContain("12:05 · AAA111 · SamReady to serve1 × RiceLargeNote: no onions£9.50");
    expect(within(second).queryByRole("button")).toBeNull();
    expect(screen.getByText("2 orders haven’t been served yet.")).toBeTruthy();
    await press("Served AAA111");
    expect(step.mock.calls[0]).toEqual(["o1", { step: "complete", refreshPage: true }]);
    expect(await screen.findByText("This order was cancelled.")).toBeTruthy();
  });

  it("takes the money with change, and the table is free", async () => {
    payBill.mockResolvedValue({ ok: true, paid: { totalPence: 950, method: "cash" } });
    const update = show(bill([round({ status: "completed" })]));
    expect(screen.queryByText(/served yet/)).toBeNull();
    await userEvent.type(screen.getByLabelText("Cash received (optional)"), "5");
    expect(screen.getByRole("button", { name: "Paid £9.50" }).hasAttribute("disabled")).toBe(true);
    await press("£20.00");
    await press("Paid £9.50");
    expect(payBill.mock.calls[0]).toEqual(["loc", "t4", "b1", { method: "cash", expectedTotalPence: 950 }]);
    update(null);
    expect(screen.getByText("Table 4 is free")).toBeTruthy();
    expect(screen.getByText("Change: £10.50")).toBeTruthy();
  });

  it("says when a colleague settled the bill first", async () => {
    const update = show(bill());
    update(null);
    expect(screen.getByText("The last bill is settled. This table is free.")).toBeTruthy();
    await press(/^Fries/);
    update(bill(undefined, 950, "b2")); // other guests, by a colleague: the order being typed in stays
    expect(screen.getByRole("button", { name: "Send to the kitchen" }).hasAttribute("disabled")).toBe(false);
  });

  it("shows the bill when a colleague was first at a free table", () => {
    const update = show(null);
    update(bill());
    expect(screen.getByRole("heading", { name: "Ordered so far" })).toBeTruthy();
  });

  it("with everything cancelled the table is freed without paying", async () => {
    payBill.mockResolvedValue({ ok: true, paid: { totalPence: 0, method: null } });
    show(bill([round({ status: "cancelled" })], 0));
    expect(screen.queryByRole("radio")).toBeNull();
    await press("Free the table");
    expect(payBill.mock.calls[0][3]).toEqual({ method: null, expectedTotalPence: 0 });
    expect(await screen.findByText("Table 4 is free")).toBeTruthy();
  });
});

describe("FloorList", () => {
  it("shows which tables are free, how long the others are taken, and what they owe", () => {
    const table = { seats: 1, isActive: true };
    const taken = { id: "b", openedAt: "2026-12-15T11:25:00.000Z", totalPence: 2450, ready: 1, cooking: 2 };
    render(<FloorList floor={{ now: NOW, location: { id: "loc", name: "Main" }, tables: [{ ...table, id: "1", label: "1", bill: null }, { ...table, id: "2", label: "2", bill: taken }] }} />);
    expect(screen.getAllByRole("link").map((a) => [a.getAttribute("href"), a.textContent])).toEqual([
      ["/staff/tables/loc/1", "Table 1Free · 1 seat"],
      ["/staff/tables/loc/2", "Table 2In use · 1 h 5 min£24.50Ready to serveIn the kitchen"],
    ]);
    expect(sittingFor(NOW, "2026-12-15T12:29:00.000Z")).toBe("0 min"); // clocks a little apart
  });
});
