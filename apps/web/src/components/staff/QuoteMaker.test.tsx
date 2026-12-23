import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CateringItem, QuotePrice } from "@/lib/quotes";
import { CopyLink } from "./CopyLink";
import { QuoteMaker } from "./QuoteMaker";

const { preview, create } = vi.hoisted(() => ({ preview: vi.fn(), create: vi.fn() }));
vi.mock("@/app/staff/quote-actions", () => ({ previewQuoteAction: preview, createQuoteAction: create }));

const item = (id: string, kind: CateringItem["kind"], pricePence: number): CateringItem => ({ id, kind, name: id, description: "", pricePence, minGuests: 1, isActive: true });
const price = (totalPence: number): { ok: true; price: QuotePrice } => ({
  ok: true,
  price: { guests: 40, lines: [], perGuestPence: 1000, totalPence, vatRateBps: 2000, vatPence: 1, depositPercent: 30, depositPence: 100, balancePence: totalPence - 100 },
});
const show = (over = {}) =>
  render(<QuoteMaker enquiryId="e1" version={1} items={[item("Feast", "package", 1000), item("Drinks", "per_guest", 150)]} first={{ guests: "40", packageId: "Feast", extraIds: [] }} firstPrice={price(40_000)} message="" {...over} />);
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("QuoteMaker", () => {
  beforeEach(() => void [preview, create].forEach((f) => f.mockReset()));

  it("asks for the price after every change, and sends the total that was shown", async () => {
    preview.mockResolvedValue(price(46_000));
    create.mockResolvedValue({ ok: true });
    show();
    expect(screen.getByText("£400.00")).toBeTruthy();
    await userEvent.click(screen.getByLabelText("Drinks, £1.50 per guest"));
    expect(await screen.findByText("£460.00")).toBeTruthy();
    expect(preview).toHaveBeenCalledWith("e1", { guests: "40", packageId: "Feast", extraIds: ["Drinks"] });
    await userEvent.type(screen.getByLabelText("Message to the customer (optional)"), "Hello ");
    await press("Make quote 1");
    expect((await screen.findByRole("status")).textContent).toContain("The quote is ready.");
    expect(create).toHaveBeenCalledWith("e1", { choice: { guests: "40", packageId: "Feast", extraIds: ["Drinks"] }, message: "Hello", version: 1, expectedTotalPence: 46_000 });
  });

  it("ignores an older price that arrives late", async () => {
    let late: (value: unknown) => void = () => undefined;
    preview.mockReturnValueOnce(new Promise((resolve) => (late = resolve))).mockResolvedValueOnce(price(40_000));
    show();
    const drinks = screen.getByLabelText("Drinks, £1.50 per guest");
    await userEvent.click(drinks);
    await userEvent.click(drinks);
    late(price(46_000));
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>("button", { name: "Make quote 1" }).disabled).toBe(false));
    expect(screen.queryByText("£460.00")).toBeNull();
  });

  it("can't make a quote without a price, and says what is wrong", async () => {
    preview.mockResolvedValue({ ok: false, message: "Check the highlighted fields.", fieldErrors: { guests: "Feast is for 20 guests or more." } });
    show();
    await userEvent.type(screen.getByLabelText("Guests"), "{Backspace}");
    expect(await screen.findByText("Feast is for 20 guests or more.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Make quote 1" }).disabled).toBe(true);
  });

  it("shows why it was refused, with the new price; a new version is asked for first", async () => {
    preview.mockResolvedValue(price(50_000));
    create.mockResolvedValue({ ok: false, message: "The prices have changed.", fieldErrors: {} });
    show({ version: 2 });
    await press("Make a new version…");
    expect(screen.getByText(/link to quote 1 will then say that it was replaced/)).toBeTruthy();
    await screen.findByText("£500.00");
    await press("Make quote 2");
    expect((await screen.findByRole("alert")).textContent).toBe("The prices have changed.");
  });
});

describe("CopyLink", () => {
  it("shows the address when the browser refuses to copy", async () => {
    render(<CopyLink path="/catering/quote/abc" label="Copy" />);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) }, configurable: true });
    await press("Copy");
    expect(screen.getByRole("status").textContent).toBe("Copy this address: http://localhost:3000/catering/quote/abc");
  });
});
