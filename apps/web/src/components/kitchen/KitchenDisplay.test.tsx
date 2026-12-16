import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REFRESH_MS } from "@/lib/use-kitchen-board";
import type { KitchenBoard, KitchenOrder } from "@/lib/order-types";
import { KitchenDisplay } from "./KitchenDisplay";

const { step, undo } = vi.hoisted(() => ({ step: vi.fn(), undo: vi.fn() }));
vi.mock("@/app/staff/order-actions", () => ({ orderStepAction: step, undoStepAction: undo }));

const order = (reference: string, over: Partial<KitchenOrder> = {}): KitchenOrder => ({
  id: reference,
  reference,
  status: "placed",
  collectionAt: "2026-12-15T13:00:00.000Z",
  lines: [{ id: `${reference}-1`, name: "Fries", brandName: "B", options: [], quantity: 1, stationId: "fryer", prepStatus: "waiting" }],
  ...over,
});
const board = (...orders: KitchenOrder[]): KitchenBoard => ({
  now: "2026-12-15T12:00:00.000Z",
  location: { id: "loc", name: "Kitchen", timeZone: "Europe/London" },
  stations: [{ id: "fryer", name: "Fryer" }],
  orders,
});
const answer = (data: KitchenBoard) => Response.json(data);
const fetchMock = vi.fn<typeof fetch>();
const refresh = () => act(() => vi.advanceTimersByTimeAsync(REFRESH_MS + 50));

describe("KitchenDisplay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    step.mockReset();
    undo.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows new orders by itself (AC-06)", async () => {
    fetchMock.mockResolvedValue(answer(board(order("AAA111"))));
    render(<KitchenDisplay initial={board()} station="all" />);
    expect(screen.getByText("Nothing to cook right now")).toBeTruthy();
    await refresh();
    expect(screen.getByText("AAA111")).toBeTruthy();
  });

  it("keeps the orders on screen when the connection drops, then recovers", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(answer(board(order("BBB222"))));
    render(<KitchenDisplay initial={board(order("AAA111"))} station="all" />);
    await refresh();
    expect(screen.getByText("AAA111")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("No connection");
    await refresh();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("BBB222")).toBeTruthy();
  });

  it("an answer asked for before a tap doesn't undo the tap", async () => {
    let finish: (r: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    step.mockResolvedValue({ ok: true, order: order("AAA111", { status: "accepted" }) });
    render(<KitchenDisplay initial={board(order("AAA111"))} station="all" />);
    await refresh(); // the request is now on its way
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Accept: order AAA111" })));
    await act(async () => finish(answer(board(order("AAA111"))))); // older than the tap
    expect(screen.getByText("Accepted")).toBeTruthy();
  });

  describe("undo", () => {
    const tap = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
    const line = (id: string, prepStatus: "waiting" | "preparing") => ({ ...order("X").lines[0], id, prepStatus });

    it("takes back a wrong Ready: each dish returns to what it was", async () => {
      const before = order("AAA111", { status: "preparing", lines: [line("l1", "preparing"), line("l2", "waiting")] });
      step.mockResolvedValue({ ok: true, order: { ...before, status: "ready" } });
      undo.mockResolvedValue({ ok: true, order: before });
      render(<KitchenDisplay initial={board(before)} station="all" />);
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
      await tap("Ready: order AAA111");
      expect(screen.getByText("Order AAA111: ready")).toBeTruthy();
      await tap(/^Undo/);
      expect(undo).toHaveBeenCalledWith("AAA111", {
        step: "prep",
        from: "ready",
        lines: [{ id: "l1", to: "preparing" }, { id: "l2", to: "waiting" }],
      });
      expect(screen.getByText("Preparing")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    });

    it("brings back an order that was marked collected by mistake, in its place", async () => {
      const ready = order("AAA111", { status: "ready" });
      step.mockResolvedValue({ ok: true, order: { ...ready, status: "completed" } });
      undo.mockResolvedValue({ ok: true, order: ready });
      render(<KitchenDisplay initial={board(ready, order("BBB222", { status: "ready" }))} station="all" />);
      await tap("Collected: order AAA111");
      expect(screen.queryByText("AAA111")).toBeNull();
      await tap(/^Undo/);
      expect(undo).toHaveBeenCalledWith("AAA111", { step: "complete" });
      expect(screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"))).toEqual(["Order AAA111", "Order BBB222"]);
    });

    it("stays after a lost connection, and goes when the order has moved on", async () => {
      step.mockResolvedValue({ ok: true, order: order("AAA111", { status: "accepted" }) });
      undo.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce({ ok: false, message: "This order has moved on.", refused: true });
      render(<KitchenDisplay initial={board(order("AAA111"))} station="all" />);
      await tap("Accept: order AAA111");
      await tap(/^Undo/);
      expect(screen.getByRole("alert").textContent).toContain("No connection");
      await tap(/^Undo/);
      expect(screen.getByRole("alert").textContent).toContain("moved on");
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    });
  });

  it("marks late orders, but not ones that are ready", () => {
    const past = { collectionAt: "2026-12-15T11:30:00.000Z" };
    render(<KitchenDisplay initial={board(order("AAA111", past), order("BBB222", { ...past, status: "ready" }), order("CCC333"))} station="all" />);
    expect(screen.getAllByText("Late")).toHaveLength(1);
  });

  it("stops and says so when signed out", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
    render(<KitchenDisplay initial={board(order("AAA111"))} station="all" />);
    await refresh();
    expect(screen.getByText("You’ve been signed out")).toBeTruthy();
    await refresh();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
