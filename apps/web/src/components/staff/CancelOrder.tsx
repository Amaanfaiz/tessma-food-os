"use client";

import { useActionState, useState } from "react";
import { cancelOrderAction } from "@/app/staff/order-actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { FormAlert } from "@/components/ui/FormAlert";
import { initialFormState } from "@/lib/forms";
import { formatPence } from "@/lib/money";
import { CANCEL_REASONS, canCancel, type OrderDetail } from "@/lib/order-types";

type Props = Pick<OrderDetail, "id" | "status" | "totalPence" | "customerPhone" | "cancellation">;

/** Cancelling an order, and how that went. Nothing for an order that was handed over or never paid. */
export function CancelOrder({ id, status, totalPence, customerPhone, cancellation }: Props) {
  const [state, action, pending] = useActionState(cancelOrderAction.bind(null, id), initialFormState);
  const [open, setOpen] = useState(false);
  const amount = formatPence(totalPence);
  const reasonError = state.fieldErrors?.reason;

  if (cancellation) {
    const { reason, refunded } = cancellation;
    return (
      <Card className="flex flex-col gap-3">
        <div role="status" className="flex flex-col gap-1 text-ink">
          <h2 className="text-xl font-bold">Order cancelled</h2>
          <p>Reason: {CANCEL_REASONS[reason]}</p>
          <p className="font-semibold">{refunded ? `${amount} refunded (simulated).` : `${amount} still has to be refunded.`}</p>
        </div>
        {!refunded && (
          <form action={action} className="flex flex-col items-start gap-3">
            <FormAlert state={state} />
            <input type="hidden" name="reason" value={reason} />
            <Button type="submit" loading={pending} loadingLabel="Refunding…">
              Try the refund again
            </Button>
          </form>
        )}
        <p className="text-sm text-ink-muted">The customer sees this on their order page. We don’t send a message, so call them if they may be on their way: {customerPhone}.</p>
      </Card>
    );
  }
  if (!canCancel(status)) return null;
  if (!open) {
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Cancel this order…
        </Button>
      </div>
    );
  }
  return (
    <Card>
      <form key={state.attempt} action={action} noValidate className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink">Cancel this order?</h2>
        <p className="text-ink">
          The kitchen stops, and the customer gets {amount} back. This can’t be undone.
        </p>
        <FormAlert state={state} />
        <fieldset className="flex flex-col gap-2" aria-describedby={reasonError ? "cancel-reason-error" : undefined}>
          <legend className="pb-2 font-semibold text-ink">Why? The customer sees the reason.</legend>
          {reasonError && (
            <p id="cancel-reason-error" className="text-sm font-semibold text-danger-700">
              <span aria-hidden="true">! </span>
              {reasonError}
            </p>
          )}
          {Object.entries(CANCEL_REASONS).map(([value, label], i) => (
            <ChoiceRow key={value} type="radio" name="reason" value={value} label={label} invalid={!!reasonError} defaultChecked={state.values?.reason === value} autoFocus={i === 0} />
          ))}
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="danger" loading={pending} loadingLabel="Cancelling…">
            Cancel and refund {amount}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
            Keep the order
          </Button>
        </div>
      </form>
    </Card>
  );
}
