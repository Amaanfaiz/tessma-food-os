"use client";

import { useState } from "react";
import { decidePriceAction } from "@/app/staff/dish-actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/states";
import { calendarDay } from "@/lib/collection-text";
import { wantedPrice, type PriceRequest } from "@/lib/kitchen-dishes";
import { formatPence } from "@/lib/money";

/** The prices managers asked for: old and new, and yes or no. */
export function PriceRequests({ requests }: { requests: PriceRequest[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function decide(r: PriceRequest, approve: boolean) {
    setBusy(`${r.id} ${approve}`);
    setDone(null);
    setProblem(null);
    const result = await decidePriceAction(r.id, approve).catch(() => ({ ok: false as const, message: "No connection. Check the page and try again." }));
    if (!result.ok) setProblem(result.message);
    else setDone(approve ? `Approved. ${r.dish} at ${r.kitchen.name} costs ${formatPence(r.pricePence ?? r.brandPricePence)} from ${calendarDay(r.startsOn)}.` : `Not approved. ${r.dish} at ${r.kitchen.name} stays ${formatPence(r.nowPence)}.`);
    setBusy(null);
  }

  return (
    <section aria-labelledby="requests-heading" className="flex flex-col gap-3">
      <h2 id="requests-heading" className="text-xl font-bold text-ink">
        New prices to approve{requests.length > 0 && <span className="font-normal text-ink-muted"> ({requests.length})</span>}
      </h2>
      <p role="status" className="font-semibold text-success-700 empty:hidden">
        {done}
      </p>
      {problem && <ErrorState title={problem} />}
      {requests.length === 0 ? (
        <p className="text-ink-muted">Nothing is waiting for you.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {requests.map((r) => (
            <li key={r.id}>
              <Card className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
                  <h3 className="text-lg font-semibold text-ink">{r.dish}</h3>
                  <p className="text-sm text-ink-muted">
                    {r.brand} · {r.kitchen.name} · asked by {r.by}
                  </p>
                  <p className="text-lg text-ink">
                    <span className="sr-only">Now </span>
                    {formatPence(r.nowPence)} <span aria-hidden="true">→</span>
                    <span className="sr-only">, new: </span> <strong>{wantedPrice(r.pricePence, r.brandPricePence)}</strong>
                  </p>
                  <p className="text-sm text-ink-muted">Yes starts it on {calendarDay(r.startsOn)}.</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" aria-label={`No, keep the price of ${r.dish}`} disabled={busy !== null} loading={busy === `${r.id} false`} loadingLabel="Saving…" onClick={() => decide(r, false)}>
                    No
                  </Button>
                  <Button aria-label={`Yes, change the price of ${r.dish}`} disabled={busy !== null} loading={busy === `${r.id} true`} loadingLabel="Saving…" onClick={() => decide(r, true)}>
                    Yes
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
