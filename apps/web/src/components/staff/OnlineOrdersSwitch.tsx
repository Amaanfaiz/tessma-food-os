"use client";

import { useState } from "react";
import { setOnlineOrdersAction } from "@/app/staff/order-actions";
import { KitchenDialog } from "@/components/kitchen/OrderMenu";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { ErrorState } from "@/components/ui/states";
import { slotTime } from "@/lib/collection-text";
import type { OrdersOff } from "@/lib/storefront-types";

const PAUSES = [
  { label: "For 20 minutes", minutes: 20 },
  { label: "For 1 hour", minutes: 60 },
  { label: "Until I switch them on", minutes: null },
];

type Props = { locationId: string; timeZone: string; off: OrdersOff | null; disabled?: boolean; onChanged?: (off: OrdersOff | null) => void };

/** Stops new online orders when it is too busy (ADR 0035). On the kitchen's screen and on the location's page. */
export function OnlineOrdersSwitch({ locationId, timeZone, off, disabled, onChanged }: Props) {
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function change(minutes?: number | null) {
    setChoosing(false);
    setSaving(true);
    setProblem(null);
    const result = await setOnlineOrdersAction(locationId, minutes === undefined ? { on: true } : { on: false, minutes }).catch(() => ({
      ok: false as const,
      message: "No connection. Check the screen and try again.",
    }));
    if (result.ok) onChanged?.(result.off);
    else setProblem(result.message);
    setSaving(false);
  }

  return (
    <div className={cx("flex flex-col gap-3 rounded-md border p-4", off ? "border-danger-600 bg-danger-50" : "border-border bg-surface")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="status" className="flex min-w-0 flex-1 basis-60 flex-col items-start gap-1">
          {off ? <strong className="text-xl text-danger-700">Online orders: off</strong> : <Badge tone="success">Online orders: on</Badge>}
          <p className="text-ink">
            {!off ? "Customers can order in the app." : off.until ? `They start again by themselves at ${slotTime(off.until, timeZone)}.` : "They stay off until you switch them on."}
          </p>
        </div>
        <Button size="lg" variant={off ? "primary" : "secondary"} loading={saving} loadingLabel="Saving…" disabled={disabled} onClick={() => (off ? change() : setChoosing(true))}>
          {off ? "Switch orders on" : "Switch orders off"}
        </Button>
      </div>
      {problem && <ErrorState title={problem} />}
      {choosing && (
        <KitchenDialog title="Switch online orders off" onClose={() => setChoosing(false)}>
          <p>Orders you already have carry on. The till, phone and tables keep working.</p>
          {PAUSES.map((p) => (
            <Button key={p.label} size="lg" fullWidth onClick={() => change(p.minutes)}>
              {p.label}
            </Button>
          ))}
        </KitchenDialog>
      )}
    </div>
  );
}
