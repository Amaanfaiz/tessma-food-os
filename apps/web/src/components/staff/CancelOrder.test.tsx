import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CancelOrder } from "./CancelOrder";

const { cancel } = vi.hoisted(() => ({ cancel: vi.fn() }));
vi.mock("@/app/staff/order-actions", () => ({ cancelOrderAction: cancel }));

const order = { id: "o1", status: "accepted", totalPence: 1095, customerPhone: "07700900123", cancellation: null, paymentMethod: "online", paymentSimulated: true } as const;
const press = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));

describe("CancelOrder", () => {
  beforeEach(() => void cancel.mockReset());

  it("asks first, with the amount, and changes nothing if they keep the order", async () => {
    render(<CancelOrder {...order} />);
    await press("Cancel this order…");
    expect(screen.getByText(/customer gets £10.95 back. This can’t be undone/)).toBeTruthy();
    await press("Keep the order");
    expect(screen.getByRole("button", { name: "Cancel this order…" })).toBeTruthy();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("sends the reason, and points to a missing one", async () => {
    cancel.mockResolvedValueOnce({ status: "error", message: "Check the highlighted fields.", fieldErrors: { reason: "Choose a reason." }, attempt: 1 });
    cancel.mockResolvedValueOnce({ status: "saved", attempt: 2 });
    render(<CancelOrder {...order} />);
    await press("Cancel this order…");
    await press("Cancel and refund £10.95");
    expect(await screen.findByText("Choose a reason.")).toBeTruthy();
    await userEvent.click(screen.getByLabelText("Sold out"));
    await press("Cancel and refund £10.95");
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));
    expect((cancel.mock.calls[1][2] as FormData).get("reason")).toBe("sold_out");
  });

  it("offers to try a failed refund again, and not one that worked", () => {
    const { rerender } = render(<CancelOrder {...order} status="cancelled" cancellation={{ reason: "sold_out", refunded: false }} />);
    expect(screen.getByText("£10.95 still has to be refunded.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try the refund again" })).toBeTruthy();
    rerender(<CancelOrder {...order} status="cancelled" cancellation={{ reason: "sold_out", refunded: true }} />);
    expect(screen.getByRole("status").textContent).toContain("£10.95 refunded (simulated).");
    rerender(<CancelOrder {...order} status="cancelled" paymentSimulated={false} cancellation={{ reason: "sold_out", refunded: true }} />);
    expect(screen.getByRole("status").textContent).toContain("£10.95 refunded to their card.");
    rerender(<CancelOrder {...order} status="cancelled" paymentSimulated={false} cancellation={{ reason: "sold_out", refunded: true, heldOnly: true }} />);
    expect(screen.getByRole("status").textContent).toContain("£10.95 was only held on their card, and is released.");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("till money is given back by hand, and confirmed", async () => {
    cancel.mockResolvedValue({ status: "saved", attempt: 1 });
    const cancelled = { ...order, status: "cancelled", customerPhone: null, paymentMethod: "cash" } as const;
    const { rerender } = render(<CancelOrder {...cancelled} cancellation={{ reason: "sold_out", refunded: false }} />);
    expect(screen.getByText("Give the customer £10.95 back in cash.")).toBeTruthy();
    await press("£10.95 given back");
    await waitFor(() => expect((cancel.mock.calls[0][2] as FormData).get("moneyReturned")).toBe("yes"));
    rerender(<CancelOrder {...cancelled} paymentMethod={null} cancellation={{ reason: "sold_out", refunded: false }} />);
    expect(screen.getByText(/Nothing was paid/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each(["completed", "pending_payment", "cancelled"] as const)("has nothing to offer for %s", (status) => {
    const { container } = render(<CancelOrder {...order} status={status} />);
    expect(container.textContent).toBe("");
  });
});
