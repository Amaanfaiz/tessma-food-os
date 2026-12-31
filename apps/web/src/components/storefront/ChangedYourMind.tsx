"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { askToCancelAction, cancelMyOrderAction } from "@/app/order/actions";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { phoneLink } from "@/lib/driver";
import type { OrderStatus, OwnOrder } from "@/lib/storefront-types";

type Props = {
  orderId: string;
  status: OrderStatus;
  /** Only for who placed the order (ADR 0041). */
  yours: OwnOrder;
  /** The kitchen's. */
  phone: string | null;
  /** Something changed, or may have: look now. */
  onChanged: () => Promise<void>;
};

/**
 * Until the kitchen accepts, the customer cancels the order here. After that the kitchen decides: they can ask, or call.
 * Closed until they want it: most customers never do.
 */
export function ChangedYourMind({ orderId, status, yours, phone, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string>();
  if (status === "completed" || status === "cancelled" || status === "pending_payment") return null;

  async function send(ask: () => ReturnType<typeof cancelMyOrderAction>) {
    if (sending) return;
    setSending(true);
    setProblem(null);
    setReasonError(undefined);
    const result = await ask().catch(() => ({ ok: false as const, message: "No connection. Try again: it is safe to repeat.", fieldError: undefined }));
    if (result.ok) setOpen(false);
    else if (result.fieldError) setReasonError(result.fieldError);
    else setProblem(result.message);
    await onChanged();
    setSending(false);
  }

  const call = phone && (
    <a href={phoneLink(phone)} aria-label={`Call ${phone}, the kitchen`} className={buttonClass({ variant: "secondary", fullWidth: true })}>
      Call {phone}
    </a>
  );
  const box = (title: string, text: ReactNode, children?: ReactNode) => (
    <Card role="group" aria-labelledby="change-title" className="flex flex-col gap-3">
      <div role="status" className="flex flex-col gap-1">
        <h2 id="change-title" className="text-xl font-bold text-ink">
          {title}
        </h2>
        <p className="text-ink">{text}</p>
      </div>
      {problem && <ErrorState icon title={problem} />}
      {children}
    </Card>
  );
  const keep = (
    <Button variant="secondary" fullWidth disabled={sending} onClick={() => setOpen(false)}>
      Keep my order
    </Button>
  );

  if (yours.canCancel) {
    return open
      ? box(
          "Cancel this order?",
          "You won’t pay anything.",
          <>
            {/* First: a quick double tap must not cancel. */}
            {keep}
            <Button variant="danger" fullWidth loading={sending} loadingLabel="Cancelling…" onClick={() => void send(() => cancelMyOrderAction(orderId))}>
              Yes, cancel my order
            </Button>
          </>,
        )
      : box(
          "Changed your mind?",
          "You can cancel for free until the kitchen accepts your order.",
          <Button variant="secondary" fullWidth onClick={() => setOpen(true)}>
            Cancel my order
          </Button>,
        );
  }
  if (yours.request) {
    if (!yours.request.declined && status !== "out_for_delivery") return box("You asked to cancel", "Your order goes on until the kitchen answers. The answer appears here.", call);
    return box("Your order goes on", yours.request.declined ? "The kitchen can’t cancel it any more, because they are already making your food." : "It has already left the kitchen.", call);
  }
  if (!yours.canAsk) return phone ? box("Something wrong?", "It’s too late to cancel here, but you can call the kitchen.", call) : null;

  if (open) {
    const ask = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
      void send(() => askToCancelAction(orderId, reason));
    };
    return box(
      "Ask to cancel",
      "The kitchen decides, because they may have started on your food.",
      <form onSubmit={ask} noValidate className="flex flex-col gap-3">
        <TextField label="Why do you want to cancel?" name="reason" multiline autoFocus required maxLength={200} error={reasonError} />
        <Button type="submit" fullWidth loading={sending} loadingLabel="Sending…">
          Ask the kitchen
        </Button>
        {keep}
      </form>,
    );
  }
  return box(
    "Need to cancel?",
    "The kitchen has accepted your order, so please ask them first.",
    <>
      <Button variant="secondary" fullWidth onClick={() => setOpen(true)}>
        Ask to cancel
      </Button>
      {call}
    </>,
  );
}
