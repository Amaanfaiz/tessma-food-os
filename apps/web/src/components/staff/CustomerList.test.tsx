import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CustomerPage, CustomerSummary } from "@/lib/customer-list";
import { CustomerList } from "./CustomerList";
import { StopOffers } from "./StopOffers";

const { search, stop } = vi.hoisted(() => ({ search: vi.fn(), stop: vi.fn() }));
vi.mock("@/app/staff/customer-actions", () => ({ searchCustomersAction: search, stopOffersAction: stop }));

const person = (name: string, over: Partial<CustomerSummary> = {}): CustomerSummary => ({
  id: name, name, email: `${name.toLowerCase()}@example.test`, phone: null, joinedAt: "2026-12-01T10:00:00Z", orders: 0, spentPence: 0, lastOrderAt: null, offers: { email: false, sms: false }, ...over,
});
const page = (customers: CustomerSummary[], nextCursor: string | null = null): CustomerPage => ({
  customers, nextCursor, rules: { regularOrders: 3, regularDays: 90, newDays: 30, awayDays: 60 },
});
// Waits: a button says "Loading…" for a moment after the results are there.
const press = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));
const show = (first: CustomerPage) => render(<CustomerList view="regular" label="Regulars" first={first} timeZone="Europe/London" />);

describe("CustomerList", () => {
  beforeEach(() => void [search, stop].forEach((f) => f.mockReset()));

  it("shows what each customer ordered and agreed to", () => {
    show(page([person("Rita", { phone: "07700900123", orders: 3, spentPence: 2200, lastOrderAt: "2026-12-12T12:00:00Z", offers: { email: true, sms: false } }), person("Alan")]));
    const [, rita, alan] = screen.getAllByRole("row");
    expect(within(rita).getAllByRole("cell").map((c) => c.textContent)).toEqual(["07700900123", "3", "£22.00", "12 Dec 2026", "Email"]);
    expect(within(alan).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Not given", "0", "£0.00", "Never", "No"]);
  });

  it("searches within the chosen list, then loads more of the same search", async () => {
    search.mockResolvedValueOnce({ ok: true, page: page([person("Rita")], "next") }).mockResolvedValueOnce({ ok: true, page: page([person("Rosa")]) });
    show(page([person("Alan")]));
    await userEvent.type(screen.getByLabelText("Name, email or phone"), " r {Enter}");
    expect(await screen.findByRole("link", { name: "Rita" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Alan" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("1 or more customers for “r”");
    await press("Show more");
    expect(await screen.findByRole("link", { name: "Rosa" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rita" })).toBeTruthy();
    expect(search.mock.calls.map(([q]) => q)).toEqual([{ view: "regular", search: "r", cursor: undefined }, { view: "regular", search: "r", cursor: "next" }]);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("says when nobody is found, and keeps the list when a search fails", async () => {
    search.mockResolvedValueOnce({ ok: false, message: "We couldn’t search just now." }).mockResolvedValueOnce({ ok: true, page: page([]) });
    show(page([person("Alan")]));
    await press("Search");
    expect((await screen.findByRole("alert")).textContent).toContain("We couldn’t search just now.");
    expect(screen.getByRole("link", { name: "Alan" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Name, email or phone"), "zz");
    await press("Search");
    expect(await screen.findByText("Nobody found")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("StopOffers", () => {
  beforeEach(() => void stop.mockReset());

  it("asks first, and offers no way to turn them on", async () => {
    stop.mockResolvedValue({ status: "saved", message: "Email offers stopped.", attempt: 1 });
    const { rerender } = render(<StopOffers customerId="c1" channel="email" allowed />);
    await press("Stop email offers…");
    await press("Keep them on");
    expect(stop).not.toHaveBeenCalled();
    await press("Stop email offers…");
    await press("Yes, stop them");
    await waitFor(() => expect(stop.mock.calls[0].slice(0, 2)).toEqual(["c1", "email"]));
    rerender(<StopOffers customerId="c1" channel="email" allowed={false} />);
    expect((await screen.findByRole("status")).textContent).toBe("Email offers stopped.");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
