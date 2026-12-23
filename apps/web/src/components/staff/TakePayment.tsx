"use client";

import { useActionState } from "react";
import { takePaymentAction } from "@/app/staff/till-actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormAlert } from "@/components/ui/FormAlert";
import { initialFormState } from "@/lib/forms";
import { formatPence } from "@/lib/money";

/** For an order that is paid when it is collected. It can't be handed over before this. */
export function TakePayment({ id, totalPence }: { id: string; totalPence: number }) {
  const [state, action, pending] = useActionState(takePaymentAction.bind(null, id), initialFormState);
  return (
    <Card>
      <form action={action} className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink">{formatPence(totalPence)} to pay</h2>
        <FormAlert state={state} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" name="method" value="cash" disabled={pending}>
            Paid in cash
          </Button>
          <Button type="submit" size="lg" name="method" value="card" disabled={pending}>
            Paid by card
          </Button>
        </div>
      </form>
    </Card>
  );
}
