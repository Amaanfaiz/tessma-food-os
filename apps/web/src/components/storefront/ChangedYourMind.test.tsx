import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderStatus, OwnOrder } from "@/lib/storefront-types";
import { ChangedYourMind } from "./ChangedYourMind";

const { cancel, ask } = vi.hoisted(() => ({ cancel: vi.fn(), ask: vi.fn() }));
vi.mock("@/app/order/actions", () => ({ cancelMyOrderAction: cancel, askToCancelAction: ask }));

const changed = vi.fn(async () => {});
const PHONE = "0161 496 0100";
const view = (status: OrderStatus, yours: Partial<OwnOrder> = {}, phone: string | null = PHONE) => (
  <ChangedYourMind orderId="order-1" status={status} yours={{ canCancel: false, canAsk: false, request: null, ...yours }} phone={phone} onChanged={changed} />
);
const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const title = () => screen.getByRole("heading").textContent;

describe("ChangedYourMind", () => {
  beforeEach(() => void [cancel, ask, changed].forEach((f) => f.mockClear()));

  it("asks once more before it cancels, and then looks how the order stands", async () => {
    cancel.mockResolvedValueOnce({ ok: true });
    render(view("placed", { canCancel: true }));
    await press("Cancel my order");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Keep my order", "Yes, cancel my order"]); // where a double tap lands
    expect(cancel).not.toHaveBeenCalled();
    await press("Yes, cancel my order");
    expect(cancel).toHaveBeenCalledExactlyOnceWith("order-1");
    expect(changed).toHaveBeenCalledOnce();
  });

  it("the kitchen was just first: says so, and offers to ask", async () => {
    cancel.mockResolvedValueOnce({ ok: false, message: "The kitchen has just accepted your order." });
    const { rerender } = render(view("placed", { canCancel: true }));
    await press("Cancel my order");
    await press("Yes, cancel my order");
    rerender(view("accepted", { canAsk: true }));
    expect(screen.getByRole("alert").textContent).toContain("just accepted");
    expect(screen.getByRole("button", { name: /Ask the kitchen|Ask to cancel/ })).toBeTruthy();
  });

  it("asks with a reason, or calls; a lost connection can be tried again", async () => {
    render(view("preparing", { canAsk: true }));
    expect(screen.getByRole("link", { name: `Call ${PHONE}, the kitchen` }).getAttribute("href")).toBe("tel:01614960100");
    await press("Ask to cancel");
    ask.mockResolvedValueOnce({ ok: false, message: "", fieldError: "Tell the kitchen why." });
    await press("Ask the kitchen");
    const why = screen.getByLabelText("Why do you want to cancel?");
    expect(why.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(why, { target: { value: "Wrong day" } });
    ask.mockRejectedValueOnce(new Error("offline"));
    await press("Ask the kitchen");
    expect(screen.getByRole("alert").textContent).toContain("No connection");
    expect((why as HTMLTextAreaElement).value).toBe("Wrong day");
    ask.mockResolvedValueOnce({ ok: true });
    await press("Ask the kitchen");
    expect(ask).toHaveBeenLastCalledWith("order-1", "Wrong day");
  });

  it("says where the question stands, and when it is too late", () => {
    const { rerender, container } = render(view("accepted", { request: { declined: false } }));
    expect(title()).toBe("You asked to cancel");
    rerender(view("preparing", { request: { declined: true } }));
    expect(title()).toBe("Your order goes on");
    rerender(view("out_for_delivery", { request: { declined: false } }));
    expect(screen.getByText("It has already left the kitchen.")).toBeTruthy();
    rerender(view("out_for_delivery"));
    expect(title()).toBe("Something wrong?");
    rerender(view("out_for_delivery", {}, null));
    expect(container.textContent).toBe("");
    for (const status of ["completed", "cancelled"] as const) {
      rerender(view(status, { request: { declined: true } }));
      expect(container.textContent).toBe("");
    }
  });
});
