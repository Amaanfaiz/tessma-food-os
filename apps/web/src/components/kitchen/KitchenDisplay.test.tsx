import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REFRESH_MS } from "@/lib/use-kitchen-board";
import type { KitchenBoard, KitchenOrder } from "@/lib/order-types";
import { KitchenDisplay } from "./KitchenDisplay";

const { step, undo, auto, online, write, extra, delay, answered } = vi.hoisted(() => ({ answered: vi.fn(), extra: vi.fn(), delay: vi.fn(), step: vi.fn(), online: vi.fn(), undo: vi.fn(), auto: vi.fn(), write: vi.fn() }));
vi.mock("@/app/staff/order-actions", () => ({ orderStepAction: step, undoStepAction: undo, setAutoAcceptAction: auto, setOnlineOrdersAction: online, messageCustomerAction: write, setExtraTimeAction: extra, delayOrderAction: delay, answerCancelAction: answered }));

const order = (reference: string, over: Partial<KitchenOrder> = {}): KitchenOrder => ({
  id: reference,
  reference,
  status: "placed",
  collectionAt: "2026-12-15T13:00:00.000Z",
  promisedAt: "2026-12-15T13:00:00.000Z",
  answerBy: "2026-12-15T12:40:00.000Z",
  isDelivery: false,
  channel: "online",
  tableLabel: null,
  unpaid: false,
  allergies: null,
  cutlerySets: 0,
  napkins: false,
  driverName: null,
  deliveryProblem: null,
  messages: [],
  cancelRequest: null,
  lines: [{ id: `${reference}-1`, name: "Fries", brandName: "B", options: [], quantity: 1, note: null, stationId: "fryer", prepStatus: "waiting" }],
  ...over,
});
const board = (...orders: KitchenOrder[]): KitchenBoard => ({
  now: "2026-12-15T12:00:00.000Z",
  location: { id: "loc", name: "Kitchen", timeZone: "Europe/London", autoAccept: false, ordersOff: null, wait: { minutes: 20, openOrders: 0, extra: null } },
  stations: [{ id: "fryer", name: "Fryer" }],
  orders,
  cancelled: [],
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
    write.mockReset();
    // jsdom has no modal dialogs
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks the kitchen when a customer wants to cancel, and goes on after the answer", async () => {
    const asked = (declined: boolean) => ({ cancelRequest: { reason: "Wrong day", at: "2026-12-15T12:01:00.000Z", declined } });
    render(<KitchenDisplay initial={board(order("AAA", { status: "accepted" }), order("BBB", { status: "accepted" }))} station="all" />);
    expect(screen.queryByText(/wants to cancel/)).toBeNull();
    fetchMock.mockImplementation(async () => answer(board(order("AAA", { status: "accepted", ...asked(false) }), order("BBB", { status: "accepted", ...asked(false) }))));
    await refresh();
    expect(screen.getAllByText("Customer wants to cancel: “Wrong day”")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Answer: order AAA" }));
    expect(answered).not.toHaveBeenCalled();
    answered.mockResolvedValueOnce({ ok: true, order: order("AAA", { status: "accepted", ...asked(true) }) });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "No, keep the order" })));
    expect(answered).toHaveBeenLastCalledWith("AAA", false);
    expect(screen.getAllByText(/wants to cancel/)).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Order AAA" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Answer: order BBB" }));
    answered.mockResolvedValueOnce({ ok: true, order: order("BBB", { status: "cancelled", ...asked(false) }) });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, cancel and refund" })));
    expect(answered).toHaveBeenLastCalledWith("BBB", true);
    expect(screen.queryByRole("article", { name: "Order BBB" })).toBeNull();
  });

  it("switches online orders off for a while, says until when, and on again", async () => {
    render(<KitchenDisplay initial={board()} station="all" />);
    const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
    await press("Switch orders off");
    expect(online).not.toHaveBeenCalled(); // one wrong tap does nothing
    online.mockResolvedValueOnce({ ok: false, message: "No connection. Nothing was changed. Try again." });
    await press("For 1 hour");
    expect(online).toHaveBeenLastCalledWith("loc", { on: false, minutes: 60 });
    expect(screen.getByRole("alert").textContent).toContain("Nothing was changed");
    expect(screen.getByText("Online orders: on")).toBeTruthy();

    online.mockResolvedValueOnce({ ok: true, off: { until: "2026-12-15T12:20:00.000Z" } });
    await press("Switch orders off");
    await press("For 20 minutes");
    expect(online).toHaveBeenLastCalledWith("loc", { on: false, minutes: 20 });
    expect(screen.getByText("Online orders: off")).toBeTruthy();
    expect(screen.getByText("They start again by themselves at 12:20.")).toBeTruthy();

    online.mockResolvedValueOnce({ ok: true, off: null });
    await press("Switch orders on");
    expect(online).toHaveBeenLastCalledWith("loc", { on: true });
    expect(screen.getByText("Online orders: on")).toBeTruthy();
  });

  it("says how long a new order takes, and adds time", async () => {
    render(<KitchenDisplay initial={board()} station="all" />);
    const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
    expect(screen.getByText("A new order takes about 20 minutes.")).toBeTruthy();
    extra.mockResolvedValueOnce({ ok: true, wait: { minutes: 30, openOrders: 0, extra: { minutes: 10, until: "2026-12-15T13:00:00.000Z" } } });
    await press("Add time");
    expect(screen.queryByRole("button", { name: "No added time" })).toBeNull();
    await press("10 more minutes");
    expect(extra).toHaveBeenLastCalledWith("loc", 10);
    expect(screen.getByText("A new order takes about 30 minutes, with 10 added until 13:00.")).toBeTruthy();
    extra.mockResolvedValueOnce({ ok: true, wait: { minutes: 20, openOrders: 0, extra: null } });
    await press("Add time");
    await press("No added time");
    expect(extra).toHaveBeenLastCalledWith("loc", 0);
  });

  it("gives an order another time from its three dots, until it is cooked", async () => {
    const placed = order("AAA111", { status: "accepted" });
    delay.mockResolvedValue({ ok: true, order: { ...placed, collectionAt: "2026-12-15T13:20:00.000Z" } });
    render(<KitchenDisplay initial={board(placed, order("BBB222", { status: "ready" }))} station="all" />);
    const press = (name: string | RegExp) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
    await press(/^More for order AAA111/);
    await press("Change the time");
    expect(screen.queryByRole("button", { name: /^Back to/ })).toBeNull();
    await press("Ready at 13:20");
    expect(delay).toHaveBeenCalledWith("AAA111", 20);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("article", { name: "Order AAA111" }).textContent).toContain("13:20");
    await press(/^More for order AAA111/);
    await press("Change the time");
    expect(screen.getByText(/Now 13:20, first 13:00/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to 13:00" })).toBeTruthy();
    await press("Close");
    await press(/^More for order BBB222/);
    expect(screen.queryByRole("button", { name: "Change the time" })).toBeNull();
  });

  it("says what to pack, only when the customer asked", () => {
    render(<KitchenDisplay initial={board(order("AAA111", { cutlerySets: 2, napkins: true }), order("BBB222"))} station="fryer" />);
    expect(screen.getAllByText(/^Pack:/).map((p) => p.textContent)).toEqual(["Pack: 2 cutlery sets and napkins"]);
  });

  it("an allergy has to be read before the order is accepted", async () => {
    const placed = order("AAA111", { allergies: "peanuts" });
    placed.lines[0].note = "no salt";
    step.mockResolvedValue({ ok: true, order: { ...placed, status: "accepted" } });
    render(<KitchenDisplay initial={board(placed)} station="fryer" />);
    expect(screen.getByText("Allergy: peanuts")).toBeTruthy();
    expect(screen.getByText("Note: no salt")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Accept: order AAA111, has an allergy" }));
    expect(step).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: /^Accept/ }));
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: /^Allergy read, accept/ })));
    expect(step).toHaveBeenCalledWith("AAA111", { step: "accept", allergiesRead: true });
    expect(screen.getByText("Allergy: peanuts")).toBeTruthy(); // still there while cooking
  });

  it("switches between accepting by hand and automatically, and stays put when that fails", async () => {
    const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
    auto.mockResolvedValueOnce({ ok: false, message: "No connection. Nothing was changed. Try again." }).mockResolvedValue({ ok: true });
    render(<KitchenDisplay initial={board()} station="all" />);
    expect(screen.getByText("Accepting: by hand")).toBeTruthy();
    await press("Turn on automatic");
    expect(screen.getByRole("alert").textContent).toContain("Nothing was changed");
    expect(screen.getByText("Accepting: by hand")).toBeTruthy();
    await press("Turn on automatic");
    expect(auto).toHaveBeenLastCalledWith("loc", true);
    expect(screen.getByText("Accepting: automatic")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await press("Turn off automatic");
    expect(auto).toHaveBeenLastCalledWith("loc", false);
  });

  it("shows the table, and asks for the money before a phone order is handed over", () => {
    const table = order("AAA111", { status: "ready", channel: "counter", tableLabel: "12" });
    const phone = order("BBB222", { status: "ready", channel: "phone", unpaid: true });
    render(<KitchenDisplay initial={board(table, phone)} station="all" />);
    expect(screen.getByText(/· Table 12/)).toBeTruthy();
    expect(screen.getByText(/· Phone order/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Served: order AAA111" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Collected.*BBB222/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Take the payment: order BBB222" }).getAttribute("href")).toBe("/staff/orders/BBB222");
  });

  it("shows who has a delivery, and why one came back", () => {
    const out = order("AAA111", { status: "out_for_delivery", isDelivery: true, driverName: "Demo Driver" });
    const back = order("BBB222", { status: "ready", isDelivery: true, deliveryProblem: "nobody_home" });
    render(<KitchenDisplay initial={board(out, back)} station="all" />);
    expect(screen.getByText("Driver: Demo Driver")).toBeTruthy();
    expect(screen.getByText("Brought back: Nobody came to the door")).toBeTruthy();
  });

  it("keeps messages, details and cancelling behind the three dots", async () => {
    const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
    const placed = order("AAA111");
    render(<KitchenDisplay initial={board(placed, order("BBB222", { channel: "counter" }))} station="all" />);
    expect(screen.queryByRole("link", { name: /Cancel|details/i })).toBeNull();
    await press(/^More for order AAA111/);
    expect(screen.getByRole("link", { name: "Cancel the order…" }).getAttribute("href")).toBe("/staff/orders/AAA111?cancel=1");
    await press("Message the customer");
    write.mockResolvedValueOnce({ ok: false, message: "No connection." });
    await press("We’ll call you in a moment.");
    expect(screen.getByRole("alert").textContent).toContain("No connection.");
    write.mockImplementationOnce(async (_id: string, m: { text: string }) => ({ ok: true, order: { ...placed, messages: [{ id: "m1", text: m.text, at: placed.collectionAt }] } }));
    await press("We’ll call you in a moment.");
    expect(write.mock.calls[1]).toEqual(write.mock.calls[0]); // the same key, so it can't arrive twice
    expect(screen.getByRole("log").textContent).toContain("We’ll call you in a moment.");
    await press("Close");
    await press(/^More for order BBB222/); // taken at the till: no page to read it on
    expect(screen.queryByRole("button", { name: "Message the customer" })).toBeNull();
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
    const menu = (reference: string) => tap(`More for order ${reference}: undo, message or cancel`);
    const line = (id: string, prepStatus: "waiting" | "preparing") => ({ ...order("X").lines[0], id, prepStatus });

    it("takes back a wrong Ready: each dish returns to what it was", async () => {
      const before = order("AAA111", { status: "preparing", lines: [line("l1", "preparing"), line("l2", "waiting")] });
      step.mockResolvedValue({ ok: true, order: { ...before, status: "ready" } });
      undo.mockResolvedValue({ ok: true, order: before });
      render(<KitchenDisplay initial={board(before)} station="all" />);
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
      await tap("Ready: order AAA111");
      expect(screen.getByText("Order AAA111: ready")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull(); // nothing to hit by accident
      await menu("AAA111");
      await tap("Undo “ready”");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(undo).toHaveBeenCalledWith("AAA111", {
        step: "prep",
        from: "ready",
        lines: [{ id: "l1", to: "preparing" }, { id: "l2", to: "waiting" }],
      });
      expect(screen.getByText("Preparing")).toBeTruthy();
      await menu("AAA111");
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    });

    it("brings back an order that was marked collected by mistake, in its place", async () => {
      const ready = order("AAA111", { status: "ready" });
      step.mockResolvedValue({ ok: true, order: { ...ready, status: "completed" } });
      undo.mockResolvedValue({ ok: true, order: ready });
      render(<KitchenDisplay initial={board(ready, order("BBB222", { status: "ready" }))} station="all" />);
      await tap("Collected: order AAA111");
      expect(screen.queryByText("AAA111")).toBeNull();
      await tap("Handed over (1)");
      await tap("Bring back order AAA111");
      expect(undo).toHaveBeenCalledWith("AAA111", { step: "complete" });
      expect(screen.queryByRole("button", { name: /^Handed over/ })).toBeNull();
      expect(screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"))).toEqual(["Order AAA111", "Order BBB222"]);
    });

    it("a delivery is sent out, then delivered, and either can be taken back", async () => {
      const ready = order("AAA111", { status: "ready", isDelivery: true });
      const out = { ...ready, status: "out_for_delivery" as const };
      step.mockResolvedValueOnce({ ok: true, order: out }).mockResolvedValueOnce({ ok: true, order: { ...ready, status: "completed" } });
      undo.mockResolvedValueOnce({ ok: true, order: out });
      render(<KitchenDisplay initial={board(ready)} station="all" />);
      expect(screen.getByRole("region", { name: "Ready for the driver" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /^Collected/ })).toBeNull();
      await tap("Sent out: order AAA111");
      expect(step).toHaveBeenLastCalledWith("AAA111", { step: "send_out" });
      expect(screen.getByRole("region", { name: "Out for delivery" })).toBeTruthy();
      expect(screen.getByText("Order AAA111: sent out")).toBeTruthy();
      await tap("Delivered: order AAA111");
      expect(screen.queryByText("AAA111")).toBeNull();
      await tap("Handed over (1)");
      await tap("Bring back order AAA111");
      expect(undo).toHaveBeenCalledWith("AAA111", { step: "complete" });
      expect(screen.getByRole("region", { name: "Out for delivery" })).toBeTruthy();
    });

    it("stays after a lost connection, and goes when the order has moved on", async () => {
      step.mockResolvedValue({ ok: true, order: order("AAA111", { status: "accepted" }) });
      undo.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce({ ok: false, message: "This order has moved on.", refused: true });
      render(<KitchenDisplay initial={board(order("AAA111"))} station="all" />);
      await tap("Accept: order AAA111");
      await menu("AAA111");
      await tap("Undo “accepted”");
      expect(screen.getByRole("alert").textContent).toContain("No connection");
      await menu("AAA111");
      await tap("Undo “accepted”");
      expect(screen.getByRole("alert").textContent).toContain("moved on");
      await menu("AAA111");
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    });
  });

  describe("new-order sound", () => {
    const notes = vi.fn();
    const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    class FakeAudio {
      state = "suspended";
      currentTime = 0;
      destination = {};
      onstatechange: (() => void) | null = null;
      async resume() {
        this.state = "running";
      }
      createGain = () => ({ gain: param, connect: (to: unknown) => to });
      createOscillator = () => ({ frequency: { value: 0 }, connect: (to: unknown) => to, start: notes, stop: vi.fn() });
    }
    const CHIME = 4; // notes in one chime
    const ALARM = 12;
    let KitchenDisplay: typeof import("./KitchenDisplay").KitchenDisplay;
    const tap = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
    const grill = { lines: [{ ...order("X").lines[0], id: "g1", stationId: "grill" }] };

    beforeEach(async () => {
      vi.stubGlobal("AudioContext", FakeAudio);
      localStorage.clear();
      notes.mockReset();
      vi.resetModules(); // each test is a freshly loaded page: no sound allowed yet
      ({ KitchenDisplay } = await import("./KitchenDisplay"));
    });

    it("is off until someone turns it on, which plays it once", async () => {
      fetchMock.mockResolvedValue(answer(board(order("AAA111"))));
      render(<KitchenDisplay initial={board()} station="all" />);
      await refresh();
      expect(screen.getByText("AAA111")).toBeTruthy();
      expect(notes).not.toHaveBeenCalled();
      await tap("Sound: off");
      expect(notes).toHaveBeenCalledTimes(CHIME);
      await tap("Sound: on");
      expect(screen.getByRole("button", { name: "Sound: off" })).toBeTruthy();
      expect(notes).toHaveBeenCalledTimes(CHIME);
    });

    it("rings once per new order, and not for orders that were already there", async () => {
      fetchMock.mockImplementation(async () => answer(board(order("AAA111"))));
      render(<KitchenDisplay initial={board(order("AAA111"))} station="all" />);
      await tap("Sound: off");
      notes.mockReset();
      await refresh();
      expect(notes).not.toHaveBeenCalled();
      fetchMock.mockImplementation(async () => answer(board(order("AAA111"), order("BBB222"))));
      await refresh();
      await refresh();
      expect(notes).toHaveBeenCalledTimes(CHIME);
    });

    it("rings for an order that was accepted automatically", async () => {
      render(<KitchenDisplay initial={board()} station="all" />);
      await tap("Sound: off");
      notes.mockReset();
      fetchMock.mockImplementation(async () => answer(board(order("AAA111", { status: "accepted" }))));
      await refresh();
      await refresh();
      expect(notes).toHaveBeenCalledTimes(CHIME);
    });

    it("sounds an alarm three times for an order nobody accepts, on every station's screen, then only warns", async () => {
      const late = order("AAA111", { ...grill, answerBy: "2026-12-15T12:05:00.000Z" });
      render(<KitchenDisplay initial={board(late)} station="fryer" />);
      await tap("Sound: off");
      const alarms = async (time: string, now: KitchenOrder) => {
        notes.mockReset();
        fetchMock.mockImplementation(async () => answer({ ...board(now), now: `2026-12-15T${time}.000Z` }));
        await refresh();
        await refresh();
        return notes.mock.calls.length;
      };
      expect(await alarms("12:04:59", late)).toBe(0);
      expect(screen.queryByText(/Nobody has accepted/)).toBeNull();
      expect(await alarms("12:05:00", late)).toBe(ALARM);
      expect(screen.getByRole("alert").textContent).toContain("Nobody has accepted: AAA111");
      expect(screen.getByRole("link", { name: "See all orders" })).toBeTruthy();
      expect(await alarms("12:06:00", late)).toBe(ALARM);
      expect(await alarms("12:07:00", late)).toBe(ALARM);
      expect(await alarms("12:08:00", late)).toBe(0);
      expect(screen.getByText(/Nobody has accepted/)).toBeTruthy(); // that stays
      expect(await alarms("12:08:10", { ...late, status: "accepted", answerBy: null })).toBe(0);
      expect(screen.queryByText(/Nobody has accepted/)).toBeNull();
    });

    it("a station's screen rings only for its own dishes", async () => {
      render(<KitchenDisplay initial={board()} station="fryer" />);
      await tap("Sound: off");
      notes.mockReset();
      fetchMock.mockImplementation(async () => answer(board(order("AAA111", grill))));
      await refresh();
      expect(notes).not.toHaveBeenCalled();
      fetchMock.mockImplementation(async () => answer(board(order("AAA111", grill), order("BBB222"))));
      await refresh();
      expect(notes).toHaveBeenCalledTimes(CHIME);
    });

    it("after a reload it says the sound is paused until the first tap", async () => {
      localStorage.setItem("tessma.kitchen-sound.v1", "on");
      fetchMock.mockImplementation(async () => answer(board()));
      render(<KitchenDisplay initial={board()} station="all" />);
      expect(screen.getByText(/Sound paused/)).toBeTruthy();
      await act(async () => void fireEvent.click(document.body));
      expect(screen.queryByText(/Sound paused/)).toBeNull();
      expect(screen.getByRole("button", { name: "Sound: on" })).toBeTruthy();
    });

    it("goes back to off on a device that can't play sound", async () => {
      vi.stubGlobal("AudioContext", undefined);
      render(<KitchenDisplay initial={board()} station="all" />);
      await tap("Sound: off");
      expect(screen.getByRole("button", { name: "Sound: off" })).toBeTruthy();
      expect(screen.queryByText(/Sound paused/)).toBeNull();
    });
  });

  it("says that an order was cancelled instead of letting it vanish", async () => {
    step.mockResolvedValue({ ok: true, order: order("AAA111", { status: "accepted" }) });
    fetchMock.mockResolvedValue(answer({ ...board(), cancelled: [{ id: "AAA111", reference: "AAA111" }] }));
    render(<KitchenDisplay initial={board(order("AAA111"))} station="all" />);
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Accept: order AAA111" })));
    fireEvent.click(screen.getByRole("button", { name: /^More for order AAA111/ }));
    expect(screen.getByRole("button", { name: /^Undo/ })).toBeTruthy();
    await refresh();
    expect(screen.getByRole("alert").textContent).toContain("Cancelled, stop cooking: AAA111");
    expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
  });

  it("marks late orders, but not ones that are ready", () => {
    const past = { collectionAt: "2026-12-15T11:30:00.000Z" };
    render(<KitchenDisplay initial={board(order("AAA111", past), order("BBB222", { ...past, status: "ready" }), order("CCC333"))} station="all" />);
    expect(screen.getAllByText("Late")).toHaveLength(1);
  });

  it("marks a new order nobody accepted in words, on its own card", () => {
    render(<KitchenDisplay initial={board(order("AAA111", { answerBy: "2026-12-15T12:00:00.000Z" }), order("BBB222"))} station="all" />);
    expect(screen.getByRole("article", { name: "Order AAA111" }).textContent).toContain("Not accepted");
    expect(screen.getAllByText("Not accepted")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "See all orders" })).toBeNull(); // already here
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
