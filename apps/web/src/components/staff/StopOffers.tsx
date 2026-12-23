"use client";

import { useActionState, useState } from "react";
import { stopOffersAction } from "@/app/staff/customer-actions";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { CHANNELS, type OfferChannel } from "@/lib/customer-list";
import { initialFormState } from "@/lib/forms";

/** One way of sending offers: yes or no, and for a yes a way to stop it. Asked twice, because staff can't turn it on again. */
export function StopOffers({ customerId, channel, allowed, note }: { customerId: string; channel: OfferChannel; allowed: boolean; note?: string }) {
  const [state, action, pending] = useActionState(stopOffersAction.bind(null, customerId, channel), initialFormState);
  const [asking, setAsking] = useState(false);
  const what = `${CHANNELS[channel].toLowerCase()} offers`;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink">
        {CHANNELS[channel]} offers: <span className="font-semibold">{allowed ? "Yes" : "No"}</span>
        {allowed && note && <span className="block text-sm text-ink-muted">{note}</span>}
      </p>
      <FormAlert state={state} />
      {allowed && !asking && (
        <div>
          <Button variant="secondary" onClick={() => setAsking(true)}>
            Stop {what}…
          </Button>
        </div>
      )}
      {allowed && asking && (
        <form action={action} className="flex flex-col gap-3 rounded-md border border-border p-4">
          <p className="text-ink">Stop {what} for this customer? Only they can turn them on again, in their account.</p>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="danger" loading={pending} loadingLabel="Saving…">
              Yes, stop them
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(false)}>
              Keep them on
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
