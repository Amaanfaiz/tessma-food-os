import type { OrderStatus } from "./storefront-types";

/** An order's status in the customer's words. */
export const STATUS_TEXT: Record<OrderStatus, { title: string; text: string }> = {
  pending_payment: { title: "Waiting for payment", text: "We haven’t confirmed the payment yet." },
  placed: { title: "Order placed", text: "The kitchen has your order." },
  accepted: { title: "Order accepted", text: "The kitchen has accepted your order." },
  preparing: { title: "Being prepared", text: "The kitchen is cooking your order." },
  ready: { title: "Ready to collect", text: "Your order is ready." },
  completed: { title: "Collected", text: "Enjoy your meal." },
  cancelled: { title: "Order cancelled", text: "This order won’t be cooked." },
};
