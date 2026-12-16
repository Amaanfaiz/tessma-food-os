"use client";

import type { OrderStatus } from "@/lib/storefront-types";
import { useOrderStatus } from "@/lib/use-order-status";

const STATUS: Record<OrderStatus, { title: string; text: string }> = {
  pending_payment: { title: "Waiting for payment", text: "We haven’t confirmed the payment yet." },
  placed: { title: "Order placed", text: "The kitchen has your order." },
  accepted: { title: "Order accepted", text: "The kitchen has accepted your order." },
  preparing: { title: "Being prepared", text: "The kitchen is cooking your order." },
  ready: { title: "Ready to collect", text: "Your order is ready." },
  completed: { title: "Collected", text: "Enjoy your meal." },
  cancelled: { title: "Order cancelled", text: "This order won’t be cooked." },
};

type Props = { locationSlug: string; orderId: string; initial: OrderStatus };

/** The top of the order page. It changes by itself, and screen readers announce each change. */
export function OrderStatusHeader({ locationSlug, orderId, initial }: Props) {
  const { status, offline, finished } = useOrderStatus(locationSlug, orderId, initial);
  return (
    <header className="flex flex-col gap-1">
      <div role="status" className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold text-ink">{STATUS[status].title}</h1>
        <p className="text-ink-muted">{STATUS[status].text}</p>
      </div>
      {!finished && (
        <p role={offline ? "alert" : undefined} className={offline ? "text-sm font-medium text-danger-700" : "text-sm text-ink-muted"}>
          {offline ? "We can’t check for updates right now, so this may be out of date. Trying again…" : "This page updates by itself."}
        </p>
      )}
    </header>
  );
}
