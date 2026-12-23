"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import type { OrderStatus } from "@/lib/storefront-types";
import { useOrderStatus } from "@/lib/use-order-status";
import { OrderProgress } from "./OrderProgress";

const STATUS: Record<OrderStatus, { title: string; text: string }> = {
  pending_payment: { title: "Waiting for payment", text: "We haven’t confirmed the payment yet." },
  placed: { title: "Order placed", text: "The kitchen has your order." },
  accepted: { title: "Order accepted", text: "The kitchen has accepted your order." },
  preparing: { title: "Being prepared", text: "The kitchen is cooking your order." },
  ready: { title: "Ready to collect", text: "Your order is ready." },
  completed: { title: "Collected", text: "Enjoy your meal." },
  cancelled: { title: "Order cancelled", text: "This order won’t be cooked." },
};

type Props = { locationSlug: string; orderId: string; initial: OrderStatus; /** The collection code card. */ children?: ReactNode; /** Shown once the order is collected. */ feedback?: ReactNode };

/**
 * The top of the order page. It changes by itself, and screen readers announce each change.
 * Once the food is ready, the collection code moves above the progress: it is what they need at the counter.
 */
export function OrderStatusView({ locationSlug, orderId, initial, children, feedback }: Props) {
  const { status, offline, finished } = useOrderStatus(locationSlug, orderId, initial);
  const ready = status === "ready";
  const progress = <OrderProgress key="progress" status={status} />;
  const code = <div key="code">{children}</div>;
  return (
    <div data-ready={ready || undefined} className="group/order flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div
          role="status"
          className="flex items-start gap-4 group-data-ready/order:rounded-lg group-data-ready/order:border-2 group-data-ready/order:border-success-700 group-data-ready/order:bg-success-50 group-data-ready/order:p-4"
        >
          {ready && (
            <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-success-700 text-white">
              <Icon name="check" className="size-6" />
            </span>
          )}
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-bold text-ink">{STATUS[status].title}</h1>
            <p className={ready ? "font-semibold text-success-700" : "text-ink"}>{STATUS[status].text}</p>
          </div>
        </div>
        {!finished &&
          (offline ? (
            <p role="alert" className="flex gap-2 rounded-md border border-warning-800 bg-warning-50 p-3 text-sm text-warning-800">
              <Icon name="alert" />
              We can’t check for updates right now, so this may be out of date. Trying again…
            </p>
          ) : (
            <p className="text-sm text-ink-muted">This page updates by itself.</p>
          ))}
      </header>
      {status === "completed" && feedback}
      {ready ? [code, progress] : [progress, code]}
    </div>
  );
}
