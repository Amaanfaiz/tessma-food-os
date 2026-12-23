import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DriverBoard, MyDelivery, WaitingDelivery } from "@/lib/driver";
import { DRIVER_REFRESH_MS } from "@/lib/use-driver-board";
import { DriverDeliveries } from "./DriverDeliveries";

const { step, write } = vi.hoisted(() => ({ step: vi.fn(), write: vi.fn() }));
vi.mock("@/app/staff/driver-actions", () => ({ driverStepAction: step, driverMessageAction: write }));

const base = (id: string) => ({
  id, reference: id, locationName: "Test Kitchen", timeZone: "Europe/London", itemCount: 2,
  arrival: { from: "2026-12-15T13:10:00.000Z", until: "2026-12-15T13:25:00.000Z" },
});
const mine = (id: string): MyDelivery => ({
  ...base(id), customerName: "Test Customer", customerPhone: "07700 900123", note: "Ring the bell",
  address: { line1: "2 Example Road", line2: "Flat 3", city: "Testville", postcode: "WA14 1AB" },
  lines: [{ name: "Rice bowl", options: ["Extra rice"], quantity: 2 }], messages: [],
});
const waiting = (id: string): WaitingDelivery => ({ ...base(id), area: "WA14" });
const board = (over: Partial<DriverBoard> = {}): DriverBoard => ({ now: "2026-12-15T13:00:00.000Z", mine: [], waiting: [], cancelled: [], ...over });
const fetchMock = vi.fn<typeof fetch>();
const refresh = () => act(() => vi.advanceTimersByTimeAsync(DRIVER_REFRESH_MS + 50));
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

describe("DriverDeliveries", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    step.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("taking an order shows where it goes", async () => {
    step.mockResolvedValue({ ok: true, board: board({ mine: [mine("AAA111")] }) });
    render(<DriverDeliveries initial={board({ waiting: [waiting("AAA111")] })} />);
    expect(screen.getByText("You have no deliveries")).toBeTruthy();
    await press("Take it: order AAA111");
    expect(step).toHaveBeenCalledWith("AAA111", { step: "take" });
    expect(screen.getByRole("status").textContent).toBe("Order AAA111: you have it.");
    expect(within(screen.getByRole("article")).getByText("2 Example Road")).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Call/ }).getAttribute("href")).toBe("tel:07700900123");
    expect(screen.getByText("Note: Ring the bell")).toBeTruthy();
    expect(screen.getByText("Nothing to deliver right now")).toBeTruthy();
  });

  it("points out a message until the driver answers it", async () => {
    const asked = { id: "1", from: "customer" as const, text: "Blue door", at: "2026-12-15T13:05:00.000Z" };
    const answered = { id: "2", from: "driver" as const, text: "I’m outside.", at: "2026-12-15T13:06:00.000Z" };
    fetchMock.mockResolvedValueOnce(Response.json(board({ mine: [{ ...mine("AAA111"), messages: [asked] }] })));
    write.mockResolvedValue({ ok: true, board: board({ mine: [{ ...mine("AAA111"), messages: [asked, answered] }] }) });
    render(<DriverDeliveries initial={board({ mine: [mine("AAA111")] })} />);
    expect(screen.queryByText("New message")).toBeNull();
    await refresh();
    expect(screen.getByText("New message")).toBeTruthy();
    expect(screen.getByRole("log").textContent).toContain("Test Customer · 13:05Blue door");
    await press("I’m outside.");
    expect(write).toHaveBeenCalledWith("AAA111", { text: "I’m outside.", key: expect.any(String) });
    expect(screen.queryByText("New message")).toBeNull();
  });

  it("asks once more before delivered", async () => {
    step.mockResolvedValue({ ok: true, board: board() });
    render(<DriverDeliveries initial={board({ mine: [mine("AAA111")] })} />);
    await press(/^Delivered/);
    expect(step).not.toHaveBeenCalled();
    await press("Not yet");
    await press(/^Delivered/);
    await press("Yes, delivered");
    expect(step).toHaveBeenCalledWith("AAA111", { step: "delivered" });
    expect(screen.queryByText("2 Example Road")).toBeNull();
  });

  it("couldn’t deliver needs a reason", async () => {
    step.mockResolvedValue({ ok: true, board: board() });
    render(<DriverDeliveries initial={board({ mine: [mine("AAA111")] })} />);
    await press(/^Couldn’t deliver/);
    const send = () => screen.getByRole<HTMLButtonElement>("button", { name: "Give it back to the kitchen" });
    expect(send().disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Nobody came to the door" }));
    await press("Give it back to the kitchen");
    expect(step).toHaveBeenCalledWith("AAA111", { step: "return", reason: "nobody_home" });
    expect(screen.getByRole("status").textContent).toContain("take it back to the kitchen");
  });

  it("says why a step was refused", async () => {
    step.mockResolvedValue({ ok: false, message: "Another driver has this order." });
    render(<DriverDeliveries initial={board({ waiting: [waiting("AAA111")] })} />);
    await press(/^Take it/);
    expect(screen.getByRole("alert").textContent).toBe("Order AAA111: Another driver has this order.");
  });

  it("keeps the address without a connection, and says when an order was cancelled", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    render(<DriverDeliveries initial={board({ mine: [mine("AAA111")] })} />);
    await refresh();
    expect(screen.getByText("No connection")).toBeTruthy();
    expect(screen.getByText("2 Example Road")).toBeTruthy();
    fetchMock.mockResolvedValue(Response.json(board({ cancelled: [{ id: "AAA111", reference: "AAA111" }] })));
    await refresh();
    expect(screen.queryByText("No connection")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Cancelled: AAA111");
  });

  it.each([401, 403])("a %i takes the customer’s details off the phone", async (status) => {
    fetchMock.mockResolvedValue(Response.json({}, { status }));
    render(<DriverDeliveries initial={board({ mine: [mine("AAA111")] })} />);
    await refresh();
    expect(screen.getByText("You’ve been signed out")).toBeTruthy();
    expect(screen.queryByText("2 Example Road")).toBeNull();
  });
});
