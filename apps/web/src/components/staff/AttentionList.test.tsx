import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttentionEnquiry, AttentionGroup, AttentionOrder } from "@/lib/attention";
import { AttentionList } from "./AttentionList";
import { AUTO_REFRESH_MS, AutoRefresh } from "./AutoRefresh";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const order = (over: Partial<AttentionOrder> = {}): AttentionOrder => ({
  id: "o1", reference: "AAA111", locationId: "k1", locationName: "Test Kitchen", timeZone: "Europe/London", dueAt: "2026-12-15T13:00:00.000Z", totalPence: 2150, deliveryProblem: null, ...over,
});
const enquiry: AttentionEnquiry = { id: "e1", reference: "BBB222", eventType: "office_lunch", eventDate: "2027-06-01", guests: 40, answer: null };
const rows = () => screen.getAllByRole("listitem").map((li) => li.textContent);
const links = () => screen.getAllByRole("link").map((a) => a.getAttribute("href"));

describe("AttentionList", () => {
  it("says so when there is nothing to do", () => {
    render(<AttentionList groups={[]} />);
    expect(screen.getByRole("heading").textContent).toBe("Needs attention");
    expect(screen.getByText("Nothing is waiting for you.")).toBeTruthy();
  });

  it("says what is wrong with each order, and links to where it is solved", () => {
    const groups: AttentionGroup[] = [
      { kind: "refund", count: 1, items: [order()] },
      { kind: "brought_back", count: 1, items: [order({ id: "o2", deliveryProblem: "nobody_home" })] },
      { kind: "not_accepted", count: 1, items: [order({ id: "o3" })] },
      { kind: "late_delivery", count: 1, items: [order({ id: "o4" })] },
    ];
    render(<AttentionList groups={groups} />);
    expect(screen.getByRole("heading").textContent).toBe("Needs attention (4)");
    expect(rows()).toEqual([
      "Money owedOrder AAA111Test Kitchen · £21.50 not given back yet. Open it and cancel again.",
      "Brought backOrder AAA111Test Kitchen · Nobody came to the door",
      "Not acceptedOrder AAA111Test Kitchen · Must be ready at 13:00, Tuesday 15 December",
      "Late deliveryOrder AAA111Test Kitchen · Should have arrived at 13:00, Tuesday 15 December",
    ]);
    expect(links()).toEqual(["/staff/orders/o1", "/staff/orders/o2", "/staff/kitchen/k1", "/staff/orders/o4"]);
  });

  it("names a kitchen that takes no online orders", () => {
    const off = (id: string, until: string | null) => ({ id, name: "Test Kitchen", timeZone: "Europe/London", until });
    render(<AttentionList groups={[{ kind: "orders_off", count: 2, items: [off("k1", null), off("k2", "2026-12-15T13:20:00.000Z")] }]} />);
    expect(rows()).toEqual(["Orders offTest KitchenNo online orders until someone switches them on", "Orders offTest KitchenNo online orders until 13:20"]);
    expect(links()).toEqual(["/staff/kitchen/k1", "/staff/kitchen/k2"]);
  });

  it("shows a price that waits for an admin", () => {
    render(<AttentionList groups={[{ kind: "price_request", count: 1, items: [{ id: "p1", dish: "Burger", locationName: "Test Kitchen", nowPence: 900, pricePence: 1050, brandPricePence: 900 }] }]} />);
    expect(rows()).toEqual(["Price to approveBurgerTest Kitchen · from £9.00 to £10.50"]);
    expect(links()).toEqual(["/staff/dishes"]);
  });

  it("ratings and catering, and how many more there are", () => {
    const groups: AttentionGroup[] = [
      { kind: "low_rating", count: 9, items: [{ id: "o1", reference: "AAA111", locationName: "Test Kitchen", rating: 1 }] },
      { kind: "quote_answered", count: 1, items: [{ ...enquiry, answer: { answer: "declined", version: 2, totalPence: 61000 } }] },
      { kind: "new_enquiry", count: 1, items: [{ ...enquiry, id: "e2" }] },
    ];
    render(<AttentionList groups={groups} />);
    expect(screen.getByRole("heading").textContent).toBe("Needs attention (11)");
    expect(rows()[1]).toBe("8 more: low rating");
    expect(rows()[2]).toContain("Quote declinedCatering BBB222Office lunch for 40, ");
    expect(rows()[2]).toContain("quote 2: £610.00");
    expect(rows()[3]).toContain("New enquiry");
    expect(links()).toEqual(["/staff/feedback", "/staff/feedback", "/staff/catering/e1", "/staff/catering/e2"]);
  });
});

describe("AutoRefresh", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("refreshes while the page is in view, and stops when it is left", () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { unmount } = render(<AutoRefresh />);
    act(() => void vi.advanceTimersByTime(AUTO_REFRESH_MS));
    expect(refresh).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue(true);
    act(() => void vi.advanceTimersByTime(AUTO_REFRESH_MS * 3));
    expect(refresh).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(2);
    unmount();
    act(() => void vi.advanceTimersByTime(AUTO_REFRESH_MS * 3));
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
