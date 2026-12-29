"use client";

import { useState } from "react";
import { setAutoAcceptAction } from "@/app/staff/order-actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/states";

/** Who accepts new orders: the system, or the staff one by one. On the kitchen's screen and on the location's page. */
export function AutoAcceptSwitch({ locationId, on, disabled, onChanged }: { locationId: string; on: boolean; disabled?: boolean; onChanged?: (on: boolean) => void }) {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function change() {
    setSaving(true);
    setProblem(null);
    const result = await setAutoAcceptAction(locationId, !on).catch(() => ({ ok: false as const, message: "No connection. Check the screen and try again." }));
    if (result.ok) onChanged?.(!on);
    else setProblem(result.message);
    setSaving(false);
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="status" className="flex min-w-0 flex-1 basis-60 flex-col items-start gap-1">
          <Badge tone={on ? "success" : "neutral"}>{on ? "Accepting: automatic" : "Accepting: by hand"}</Badge>
          <p className="text-ink">{on ? "New orders are accepted at once. An order with an allergy still waits for you." : "You accept each new order yourself."}</p>
        </div>
        <Button size="lg" variant="secondary" loading={saving} loadingLabel="Saving…" disabled={disabled} onClick={change}>
          {on ? "Turn off automatic" : "Turn on automatic"}
        </Button>
      </div>
      {problem && <ErrorState title={problem} />}
    </div>
  );
}
