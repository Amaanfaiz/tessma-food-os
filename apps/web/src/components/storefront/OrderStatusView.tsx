"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { pointsText } from "@/lib/loyalty";
import { statusText } from "@/lib/order-status-text";
import type { OrderStatus } from "@/lib/storefront-types";
import { useOrderStatus } from "@/lib/use-order-status";
import { OrderProgress } from "./OrderProgress";

type Props = {
  locationSlug: string;
  orderId: string;
  initial: OrderStatus;
  isDelivery?: boolean;
  /** 0 = none. */
  pointsEarned: number;
  /** The card with the code, time and place. */
  children?: ReactNode;
  /** Shown once they have the order. */
  feedback?: ReactNode;
};

/**
 * The top of the order page. It changes by itself, and screen readers announce each change.
 * Once they have to do something (come to the counter, or the door), the code moves above the progress.
 */
export function OrderStatusView({ locationSlug, orderId, initial, isDelivery = false, pointsEarned, children, feedback }: Props) {
  const { status, offline, finished } = useOrderStatus(locationSlug, orderId, initial);
  const router = useRouter();
  const justCancelled = status === "cancelled" && initial !== "cancelled";
  // The reason and the refund are in the part of the page the server makes.
  useEffect(() => {
    if (justCancelled) router.refresh();
  }, [justCancelled, router]);
  const ready = status === (isDelivery ? "out_for_delivery" : "ready");
  const words = statusText(status, isDelivery);
  const progress = <OrderProgress key="progress" status={status} isDelivery={isDelivery} />;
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
            <h1 className="text-3xl font-bold text-ink">{words.title}</h1>
            <p className={ready ? "font-semibold text-success-700" : "text-ink"}>{words.text}</p>
          </div>
        </div>
        {pointsEarned > 0 && status !== "cancelled" && (
          <p role="status" className="font-semibold text-primary-700">
            {status === "completed" ? `You earned ${pointsText(pointsEarned)}.` : `You’ll earn ${pointsText(pointsEarned)} when ${isDelivery ? "it arrives" : "you collect it"}.`}
          </p>
        )}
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
