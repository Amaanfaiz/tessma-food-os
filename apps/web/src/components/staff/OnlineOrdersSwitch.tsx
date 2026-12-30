"use client";

import { useState } from "react";
import { setExtraTimeAction, setOnlineOrdersAction } from "@/app/staff/order-actions";
import { KitchenDialog } from "@/components/kitchen/OrderMenu";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { ErrorState } from "@/components/ui/states";
import { slotTime } from "@/lib/collection-text";
import { waitText } from "@/lib/kitchen-times";
import type { KitchenWait } from "@/lib/order-types";
import type { OrdersOff } from "@/lib/storefront-types";

const PAUSES = [
  { label: "For 20 minutes", minutes: 20 },
  { label: "For 1 hour", minutes: 60 },
  { label: "Until I switch them on", minutes: null },
];

const EXTRA = [10, 20, 30];

type Props = {
  locationId: string;
  timeZone: string;
  off: OrdersOff | null;
  disabled?: boolean;
  onChanged?: (off: OrdersOff | null) => void;
  /** On the kitchen's screen only: how long a new order takes, which staff can make longer. */
  wait?: KitchenWait;
  onWait?: (wait: KitchenWait) => void;
};

/** Stops new online orders when it is too busy (ADR 0035), or gives them more time (ADR 0036). On the kitchen's screen and on the location's page. */
export function OnlineOrdersSwitch({ locationId, timeZone, off, disabled, onChanged, wait, onWait }: Props) {
  const [choosing, setChoosing] = useState<"off" | "time" | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function change(minutes?: number | null) {
    setChoosing(null);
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

  async function addTime(minutes: number) {
    setChoosing(null);
    setSaving(true);
    setProblem(null);
    const result = await setExtraTimeAction(locationId, minutes).catch(() => ({ ok: false as const, message: "No connection. Check the screen and try again." }));
    if (result.ok) onWait?.(result.wait);
    else setProblem(result.message);
    setSaving(false);
  }

  return (
    <div className={cx("flex flex-col gap-3 rounded-md border p-4", off ? "border-danger-600 bg-danger-50" : "border-border bg-surface")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="status" className="flex min-w-0 flex-1 basis-60 flex-col items-start gap-1">
          {off ? <strong className="text-xl text-danger-700">Online orders: off</strong> : <Badge tone="success">Online orders: on</Badge>}
          <p className="text-ink">
            {!off ? (wait ? waitText(wait, timeZone) : "Customers can order in the app.") : off.until ? `They start again by themselves at ${slotTime(off.until, timeZone)}.` : "They stay off until you switch them on."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {wait && !off && (
            <Button size="lg" variant="secondary" disabled={disabled || saving} onClick={() => setChoosing("time")}>
              Add time
            </Button>
          )}
          <Button size="lg" variant={off ? "primary" : "secondary"} loading={saving} loadingLabel="Saving…" disabled={disabled} onClick={() => (off ? change() : setChoosing("off"))}>
            {off ? "Switch orders on" : "Switch orders off"}
          </Button>
        </div>
      </div>
      {problem && <ErrorState title={problem} />}
      {choosing === "time" && (
        <KitchenDialog title="More time for new orders" onClose={() => setChoosing(null)}>
          <p>For the next hour. Orders you already have keep their time.</p>
          {EXTRA.map((minutes) => (
            <Button key={minutes} size="lg" fullWidth onClick={() => addTime(minutes)}>
              {minutes} more minutes
            </Button>
          ))}
          {wait?.extra && (
            <Button size="lg" variant="secondary" fullWidth onClick={() => addTime(0)}>
              No added time
            </Button>
          )}
        </KitchenDialog>
      )}
      {choosing === "off" && (
        <KitchenDialog title="Switch online orders off" onClose={() => setChoosing(null)}>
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
