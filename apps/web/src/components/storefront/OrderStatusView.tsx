"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { sendMessageAction } from "@/app/order/actions";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Messages } from "@/components/ui/Messages";
import { slotTime } from "@/lib/collection-text";
import { pointsText } from "@/lib/loyalty";
import { CUSTOMER_REPLIES, type KitchenMessage, type Message, type NewMessage } from "@/lib/messages";
import { statusText } from "@/lib/order-status-text";
import type { Expected, OrderStatus, OrderStep } from "@/lib/storefront-types";
import { useOrderStatus } from "@/lib/use-order-status";
import { OrderProgress } from "./OrderProgress";

type Props = {
  locationSlug: string;
  orderId: string;
  initial: OrderStatus;
  /** When each step was reached. */
  initialSteps?: OrderStep[];
  initialExpected?: Expected | null;
  /** The day the order is for: a time on another day is shown with its date. */
  orderFor?: string;
  isDelivery?: boolean;
  /** 0 = none. */
  pointsEarned: number;
  /** With the driver, while they have the order. */
  initialMessages?: Message[] | null;
  /** From the kitchen, oldest first. */
  initialKitchenMessages?: KitchenMessage[];
  /** The kitchen's. */
  timeZone?: string;
  /** The card with the code, time and place. */
  children?: ReactNode;
  /** Shown once they have the order. */
  feedback?: ReactNode;
};

/**
 * The top of the order page. It changes by itself, and screen readers announce each change.
 * Once they have to do something (come to the counter, or the door), the code moves above the progress.
 */
export function OrderStatusView({ locationSlug, orderId, initial, initialSteps = [], initialExpected = null, orderFor, isDelivery = false, pointsEarned, initialMessages = null, initialKitchenMessages, timeZone = "Europe/London", children, feedback }: Props) {
  const { status, steps, expected, messages, kitchenMessages, showMessages, offline, finished } = useOrderStatus(locationSlug, orderId, { status: initial, steps: initialSteps, expected: initialExpected }, initialMessages, initialKitchenMessages);
  const router = useRouter();
  const justCancelled = status === "cancelled" && initial !== "cancelled";
  // The reason and the refund are in the part of the page the server makes.
  useEffect(() => {
    if (justCancelled) router.refresh();
  }, [justCancelled, router]);
  const ready = status === (isDelivery ? "out_for_delivery" : "ready");
  const words = statusText(status, isDelivery);
  const progress = <OrderProgress key="progress" status={status} isDelivery={isDelivery} steps={steps} expected={expected} orderFor={orderFor} timeZone={timeZone} />;
  const code = <div key="code">{children}</div>;
  const send = async (message: NewMessage) => {
    const result = await sendMessageAction(orderId, message);
    if (result.ok) showMessages(result.messages);
    return result.ok ? null : result.message;
  };
  // Above the progress: on a phone a message from the driver must be seen without scrolling far.
  const chat = messages && (
    <Card key="messages" role="group" aria-labelledby="messages-title" className="flex flex-col gap-3">
      <h2 id="messages-title" className="text-xl font-bold text-ink">
        Your driver
      </h2>
      <Messages
        messages={messages}
        me="customer"
        otherName="Your driver"
        label="Messages with your driver"
        hint="For the driver, not the kitchen. A manager can read it if something goes wrong."
        timeZone={timeZone}
        replies={CUSTOMER_REPLIES}
        onSend={send}
      />
    </Card>
  );
  return (
    <div data-ready={ready || undefined} className="group/order flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div
          role="status"
          className="flex items-start gap-4 group-data-ready/order:rounded-lg group-data-ready/order:border-2 group-data-ready/order:border-success-700 group-data-ready/order:bg-success-50 group-data-ready/order:p-4"
        >
          {ready && (
            <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-success-700 text-surface">
              <Icon name="check" className="size-6" />
            </span>
          )}
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-bold text-ink">{words.title}</h1>
            <p className={ready ? "font-semibold text-success-700" : "text-ink"}>{words.text}</p>
            {expected?.late && <p className="font-semibold text-ink">It’s taking longer than planned. Sorry about that.</p>}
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
      {/* Always there, so a new message is read out. */}
      <div aria-live="polite" className="empty:hidden">
        {kitchenMessages.length > 0 && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-xl font-bold text-ink">From the kitchen</h2>
            <ol className="flex flex-col gap-3">
              {kitchenMessages.map((m) => (
                <li key={m.id}>
                  <p className="text-sm text-ink-muted">{slotTime(m.at, timeZone)}</p>
                  <p className="break-words font-medium text-ink">{m.text}</p>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
      {status === "completed" && feedback}
      {ready ? [code, chat, progress] : [progress, code]}
    </div>
  );
}
