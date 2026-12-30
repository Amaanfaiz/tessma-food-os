import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderStatus } from "@/lib/storefront-types";
import { COLLECTED_REFRESH_MS, STATUS_REFRESH_MS } from "@/lib/use-order-status";
import { OrderStatusView } from "./OrderStatusView";

const { refresh, send } = vi.hoisted(() => ({ refresh: vi.fn(), send: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ sendMessageAction: send }));
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
const answer = (status: OrderStatus) => Response.json({ status });
const wait = () => act(() => vi.advanceTimersByTimeAsync(STATUS_REFRESH_MS + 50));
const show = (initial: OrderStatus, pointsEarned = 0) =>
  render(<OrderStatusView locationSlug="town" orderId="order-1" initial={initial} pointsEarned={pointsEarned} feedback={<p>Rate it</p>}><p>Code card</p></OrderStatusView>);
const title = () => screen.getByRole("heading").textContent;
const hide = (hidden: boolean) => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  return act(async () => void document.dispatchEvent(new Event("visibilitychange")));
};

describe("OrderStatusView", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows a new status by itself, where screen readers announce it", async () => {
    fetchMock.mockResolvedValueOnce(answer("ready"));
    show("preparing");
    expect(title()).toBe("Being prepared");
    await wait();
    expect(title()).toBe("Ready to collect");
    expect(screen.getByRole("status").textContent).toContain("Ready to collect");
    expect(fetchMock.mock.calls[0][0]).toBe("/order/town/orders/order-1/status");
  });

  it("shows what the kitchen wrote, by itself", async () => {
    fetchMock.mockResolvedValue(Response.json({ status: "accepted", kitchenMessages: [{ id: "1", text: "About 10 minutes late.", at: "2026-12-15T13:05:00.000Z" }] }));
    show("accepted");
    expect(screen.queryByText("From the kitchen")).toBeNull();
    await wait();
    expect(screen.getByRole("heading", { name: "From the kitchen" })).toBeTruthy();
    expect(screen.getByText("About 10 minutes late.")).toBeTruthy();
    expect(screen.getByText("13:05")).toBeTruthy();
  });

  it("a delivery goes on its way before it is there", async () => {
    fetchMock.mockResolvedValueOnce(answer("out_for_delivery")).mockResolvedValueOnce(answer("completed"));
    render(<OrderStatusView locationSlug="town" orderId="order-1" initial="ready" isDelivery pointsEarned={10} />);
    expect(title()).toBe("Ready for the driver");
    expect(screen.getByText("You’ll earn 10 points when it arrives.")).toBeTruthy();
    await wait();
    expect(title()).toBe("On its way");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent).at(-1)).toBe("Delivered");
    expect(screen.getAllByRole("listitem").find((li) => li.getAttribute("aria-current"))?.textContent).toBe("On its way");
    await wait();
    expect(title()).toBe("Delivered");
    expect(screen.queryByText("Ready to collect")).toBeNull();
  });

  it("messages with the driver come when they have it, and go when it is delivered", async () => {
    const hello = { id: "1", from: "driver", text: "I’m outside.", at: "2026-12-15T13:05:00.000Z" };
    const reply = { id: "2", from: "customer", text: "I’m coming to the door.", at: "2026-12-15T13:06:00.000Z" };
    fetchMock
      .mockResolvedValueOnce(Response.json({ status: "out_for_delivery", driverMessages: [hello] }))
      .mockResolvedValueOnce(Response.json({ status: "completed", driverMessages: null }));
    send.mockResolvedValue({ ok: true, messages: [hello, reply] });
    render(<OrderStatusView locationSlug="town" orderId="order-1" initial="ready" isDelivery pointsEarned={0} />);
    expect(screen.queryByRole("log")).toBeNull();
    await wait();
    expect(screen.getByRole("log").textContent).toBe("Your driver · 13:05I’m outside.");
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "I’m coming to the door." })));
    expect(send).toHaveBeenCalledWith("order-1", { text: "I’m coming to the door.", key: expect.any(String) });
    expect(screen.getByRole("log").textContent).toContain("You · 13:06");
    await wait();
    expect(screen.queryByRole("log")).toBeNull();
  });

  it("shows the time of each step and what to expect, by the kitchen's clock, without reloading", async () => {
    const at = (time: string) => `2026-07-15T${time}:00.000Z`; // summer: London is an hour ahead
    const placed = { status: "placed", at: at("16:58") } as const;
    const accepted = { status: "accepted", at: at("17:04") } as const;
    const was = { from: at("17:30"), until: at("17:30") };
    const expected = { ...was, late: false, was: null };
    const rows = () => within(screen.getByRole("list", { name: "Order progress" })).getAllByRole("listitem").map((li) => li.textContent);
    const next = (body: object) => fetchMock.mockResolvedValueOnce(Response.json(body));
    next({ status: "preparing", steps: [placed, accepted, { status: "preparing", at: at("17:10") }], expected });
    next({ status: "accepted", steps: [placed, accepted], expected: { ...expected, late: true, was } }); // undone, and late
    next({ status: "ready", steps: [placed, accepted, { status: "ready", at: at("17:41") }], expected: null });
    render(<OrderStatusView locationSlug="town" orderId="order-1" initial="accepted" initialSteps={[placed, accepted]} initialExpected={expected} pointsEarned={0} />);
    expect(rows()).toEqual(["Order placed (done) 17:58", "Order accepted 18:04", "Being prepared", "Ready to collect"]);
    expect(screen.getByText("Ready around").parentElement?.textContent).toBe("Ready around 18:30");
    expect(screen.getByRole("status").textContent).toContain("At 18:04");
    await wait();
    expect(rows()[2]).toBe("Being prepared 18:10");
    expect(screen.getByRole("status").textContent).toContain("Since 18:10");
    await wait();
    expect(rows().slice(2)).toEqual(["Being prepared", "Ready to collect"]);
    expect(screen.queryByText("Ready around")).toBeNull(); // no time that has passed
    expect(screen.getByRole("status").textContent).toContain("taking longer than planned");
    await wait();
    expect(rows().slice(2)).toEqual(["Being prepared (done)", "Ready to collect 18:41"]); // straight to ready
    expect(screen.getByRole("status").textContent).not.toContain("longer");
  });

  it("shows a new time and why, and has the rest of the page say the same", async () => {
    const time = (from: string, until = from) => ({ from: `2026-12-15T${from}:00.000Z`, until: `2026-12-15T${until}:00.000Z` });
    const first = time("18:30");
    fetchMock.mockResolvedValue(Response.json({ status: "preparing", steps: [], expected: { ...time("18:40"), late: false, was: first } }));
    render(<OrderStatusView locationSlug="town" orderId="order-1" initial="preparing" initialExpected={{ ...first, late: false, was: null }} pointsEarned={0} />);
    expect(screen.queryByText(/kitchen is busy/)).toBeNull();
    refresh.mockClear();
    await wait();
    expect(screen.getByText("Ready around").parentElement?.textContent).toBe("Ready around 18:40");
    expect(screen.getByText("The kitchen is busy, so it’s taking longer than planned. We first said 18:30. Sorry about that.")).toBeTruthy();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("says which day when it isn't today, and gives a delivery its window", () => {
    const steps = [{ status: "placed", at: "2026-07-15T17:00:00.000Z" }] as const;
    render(
      <OrderStatusView
        locationSlug="town"
        orderId="order-1"
        initial="placed"
        initialSteps={[...steps]}
        initialExpected={{ from: "2026-07-17T17:30:00.000Z", until: "2026-07-17T17:45:00.000Z", late: false, was: null }}
        isDelivery
        pointsEarned={0}
      />,
    );
    expect(screen.getByText("With you Friday around").parentElement?.textContent).toBe("With you Friday around 18:30–18:45");
  });

  it("asks less often once collected, and notices when the kitchen takes that back", async () => {
    fetchMock.mockResolvedValueOnce(answer("completed")).mockResolvedValueOnce(answer("ready"));
    show("ready");
    expect(screen.queryByText("Rate it")).toBeNull();
    await wait();
    expect(title()).toBe("Collected");
    expect(screen.getByText("Rate it")).toBeTruthy();
    expect(screen.queryByText("This page updates by itself.")).toBeNull();
    await wait();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(COLLECTED_REFRESH_MS));
    expect(title()).toBe("Ready to collect");
  });

  it("stops asking once the order is cancelled, and fetches the reason once", async () => {
    refresh.mockReset();
    fetchMock.mockResolvedValueOnce(answer("cancelled"));
    show("pending_payment");
    await wait();
    await act(() => vi.advanceTimersByTimeAsync(COLLECTED_REFRESH_MS * 3));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps the last status when the connection drops, says so, then recovers", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(answer("ready"));
    show("accepted");
    await wait();
    expect(title()).toBe("Order accepted");
    expect(screen.getByRole("alert").textContent).toContain("can’t check for updates");
    await wait();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(title()).toBe("Ready to collect");
  });

  it("marks the current step", async () => {
    fetchMock.mockResolvedValueOnce(answer("ready"));
    show("preparing");
    const current = () => screen.getAllByRole("listitem").filter((li) => li.getAttribute("aria-current") === "step");
    expect(current().map((li) => li.textContent)).toEqual(["Being prepared"]);
    await wait();
    expect(current().map((li) => li.textContent)).toEqual(["Ready to collect"]);
  });

  it.each(["pending_payment", "cancelled"] as const)("shows no progress for %s", (status) => {
    show(status);
    expect(screen.queryByRole("list", { name: "Order progress" })).toBeNull();
    expect(screen.getByText("Code card")).toBeTruthy();
  });

  it("rests while the page is out of sight and asks at once when it is seen again", async () => {
    fetchMock.mockResolvedValue(answer("ready"));
    show("preparing");
    await hide(true);
    await wait();
    expect(fetchMock).not.toHaveBeenCalled();
    await hide(false);
    expect(title()).toBe("Ready to collect");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says what the order earns, and that it is theirs once collected", () => {
    const { unmount } = show("placed", 120);
    expect(screen.getByText("You’ll earn 120 points when you collect it.")).toBeTruthy();
    unmount();
    const collected = show("completed", 120);
    expect(screen.getByText("You earned 120 points.")).toBeTruthy();
    collected.unmount();
    show("cancelled", 120);
    expect(screen.queryByText(/120 points/)).toBeNull();
  });
});
