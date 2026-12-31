import type { Cancellation, CancelReason, OrderStatus } from "./storefront-types";

const COLLECTION_TEXT: Record<OrderStatus, { title: string; text: string }> = {
  pending_payment: { title: "Waiting for payment", text: "We haven’t confirmed the payment yet." },
  placed: { title: "Order placed", text: "The kitchen has your order." },
  accepted: { title: "Order accepted", text: "The kitchen has accepted your order." },
  preparing: { title: "Being prepared", text: "The kitchen is cooking your order." },
  ready: { title: "Ready to collect", text: "Your order is ready." },
  out_for_delivery: { title: "On its way", text: "The driver has your order." },
  completed: { title: "Collected", text: "Enjoy your meal." },
  cancelled: { title: "Order cancelled", text: "This order won’t be cooked." },
};

const DELIVERY_TEXT: Partial<typeof COLLECTION_TEXT> = {
  ready: { title: "Ready for the driver", text: "Your order is cooked and goes out soon." },
  completed: { title: "Delivered", text: "Enjoy your meal." },
};

/** An order's status in the customer's words. */
export const statusText = (status: OrderStatus, isDelivery: boolean) => (isDelivery && DELIVERY_TEXT[status]) || COLLECTION_TEXT[status];

/** Why the kitchen cancelled it. The page may be shared, so nothing personal. */
export const CANCELLED_TEXT: Record<CancelReason, string> = {
  sold_out: "Sorry, something you ordered has sold out.",
  too_busy: "Sorry, the kitchen is too busy to make it in time.",
  kitchen_closed: "Sorry, the kitchen had to close.",
  customer_asked: "It was cancelled because you asked us to.",
  other: "Sorry, the kitchen couldn’t make this order.",
};

/** What happens to the money of a cancelled order. Nobody should wait for a refund of money that never left. */
export function refundText({ refunded, heldOnly }: Cancellation, amount: string): string {
  if (heldOnly) return refunded ? `You haven’t paid anything: we only held ${amount} on your card, and have let go of it.` : `You won’t pay anything: we are letting go of the ${amount} we held on your card.`;
  return refunded ? `We’ve refunded ${amount}.` : `Your refund of ${amount} is on its way.`;
}
