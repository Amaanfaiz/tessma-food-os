"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { sendMessageAction } from "@/app/order/actions";
import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon";
import { Messages } from "@/components/ui/Messages";
import { arrivalTime, slotTime } from "@/lib/collection-text";
import { pointsText } from "@/lib/loyalty";
import { CUSTOMER_REPLIES, type KitchenMessage, type Message, type NewMessage } from "@/lib/messages";
import { statusText } from "@/lib/order-status-text";
import type { Expected, OrderStatus, OrderStep, OwnOrder } from "@/lib/storefront-types";
import { useOrderStatus } from "@/lib/use-order-status";
import { ChangedYourMind } from "./ChangedYourMind";
import { EarlierSteps, ExpectedTime, ProgressBar } from "./OrderProgress";

/** Steps that go on for a while: "since". The others happen in a moment: "at". */
const LASTS: OrderStatus[] = ["preparing", "ready", "out_for_delivery"];

type Props = {
  locationSlug: string;
  orderId: string;
  initial: OrderStatus;
  /** When each step was reached. */
  initialSteps?: OrderStep[];
  initialExpected?: Expected | null;
  isDelivery?: boolean;
  /** 0 = none. */
  pointsEarned: number;
  /** With the driver, while they have the order. */
  initialMessages?: Message[] | null;
  /** From the kitchen, oldest first. */
  initialKitchenMessages?: KitchenMessage[];
  /** The kitchen's. */
  timeZone?: string;
  /** Set for whoever placed the order. */
  own?: { yours: OwnOrder | null; phone: string | null };
  /** The card with the code, time and place. */
  children?: ReactNode;
  /** Shown once they have the order. */
  feedback?: ReactNode;
};

/**
 * The top of the order page. It changes by itself, and screen readers announce each change.
 * First the time it should be there, then the step it is at. The card turns green once they have to do something: come to the counter, or the door.
 */
export function OrderStatusView({ locationSlug, orderId, initial, initialSteps = [], initialExpected = null, isDelivery = false, pointsEarned, initialMessages = null, initialKitchenMessages, timeZone = "Europe/London", own, children, feedback }: Props) {
  const { status, steps, expected, messages, kitchenMessages, yours, check, showMessages, offline, finished } = useOrderStatus(locationSlug, orderId, { status: initial, steps: initialSteps, expected: initialExpected }, initialMessages, initialKitchenMessages, own?.yours);
  const router = useRouter();
  const justCancelled = status === "cancelled" && initial !== "cancelled";
  // The reason and the refund are in the part of the page the server makes.
  useEffect(() => {
    if (justCancelled) router.refresh();
  }, [justCancelled, router]);
  // So is the card with the time to collect it.
  const movedTo = expected && initialExpected && expected.from !== initialExpected.from ? expected.from : null;
  useEffect(() => {
    if (movedTo) router.refresh();
  }, [movedTo, router]);
  const cooking = status === "placed" || status === "accepted" || status === "preparing";
  const ready = status === (isDelivery ? "out_for_delivery" : "ready");
  const words = statusText(status, isDelivery);
  const progress = { status, isDelivery, steps, timeZone };
  const since = steps.find((step) => step.status === status)?.at;
  const send = async (message: NewMessage) => {
    const result = await sendMessageAction(orderId, message);
    if (result.ok) showMessages(result.messages);
    return result.ok ? null : result.message;
  };
  // Not at the bottom: on a phone a message from the driver must be seen without scrolling far.
  const chat = messages && (
    <Card role="group" aria-labelledby="messages-title" className="flex flex-col gap-3">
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
        <Card className="flex flex-col gap-4 p-6 group-data-ready/order:border-2 group-data-ready/order:border-success-700 group-data-ready/order:bg-success-50">
          {expected && !expected.late && <ExpectedTime expected={expected} isDelivery={isDelivery} steps={steps} timeZone={timeZone} />}
          <ProgressBar {...progress} />
          <div role="status" className="flex items-start gap-4">
            {ready && (
              <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-success-700 text-surface">
                <Icon name="check" className="size-6" />
              </span>
            )}
            <div className="flex flex-col gap-1">
              <h1 className={cx("font-bold text-ink", expected ? "text-2xl" : "text-3xl")}>{words.title}</h1>
              <p className={ready ? "font-semibold text-success-700" : "text-ink"}>{words.text}</p>
              {expected && (expected.late || expected.was) && (
                <p className="font-semibold text-ink">
                  {cooking ? "The kitchen is busy, so it’s taking longer than planned." : "It’s taking longer than planned."}
                  {expected.was && ` We first said ${arrivalTime(expected.was, timeZone)}.`} Sorry about that.
                </p>
              )}
              {since && (
                <p className="text-sm text-ink-muted">
                  {LASTS.includes(status) ? "Since" : "At"} {slotTime(since, timeZone)}
                </p>
              )}
            </div>
          </div>
          <EarlierSteps {...progress} />
        </Card>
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
      {children}
      {chat}
      {own && yours && <ChangedYourMind orderId={orderId} status={status} yours={yours} phone={own.phone} onChanged={check} />}
    </div>
  );
}
