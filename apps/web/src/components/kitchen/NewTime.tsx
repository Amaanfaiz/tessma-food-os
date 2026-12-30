"use client";

import { Button } from "@/components/ui/Button";
import { slotTime } from "@/lib/collection-text";
import { laterTimes } from "@/lib/kitchen-times";
import type { KitchenOrder } from "@/lib/order-types";

type Props = {
  order: Pick<KitchenOrder, "collectionAt" | "promisedAt" | "channel" | "isDelivery">;
  /** The server's time. */
  now: string;
  timeZone: string;
  disabled: boolean;
  /** Minutes after the first time. 0 = back to it. */
  onChoose: (minutes: number) => void;
};

/** Another time for one order (ADR 0036): the times themselves, so nobody has to add up. */
export function NewTime({ order, now, timeZone, disabled, onChoose }: Props) {
  const time = (iso: string) => slotTime(iso, timeZone);
  const times = laterTimes(order, now);
  return (
    <>
      <p>
        Now {time(order.collectionAt)}
        {order.promisedAt !== order.collectionAt && `, first ${time(order.promisedAt)}`}.{" "}
        {order.channel === "online" && (order.isDelivery ? "The customer sees that it arrives later, and that the kitchen is busy." : "The customer sees the new time, and that the kitchen is busy.")}
        {order.channel === "phone" && "Call the customer: they can’t see it."}
      </p>
      {times.map(({ minutes, at }) => (
        <Button key={minutes} size="lg" fullWidth disabled={disabled} onClick={() => onChoose(minutes)}>
          Ready at {time(at)}
        </Button>
      ))}
      {times.length === 0 && <p className="font-semibold">This order is too late for a new time.</p>}
      {order.promisedAt !== order.collectionAt && order.promisedAt > now && (
        <Button size="lg" variant="secondary" fullWidth disabled={disabled} onClick={() => onChoose(0)}>
          Back to {time(order.promisedAt)}
        </Button>
      )}
    </>
  );
}
