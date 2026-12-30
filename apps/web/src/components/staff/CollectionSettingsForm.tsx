"use client";

import { useActionState } from "react";
import { saveCollectionSettingsAction } from "@/app/staff/actions";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import type { CollectionSettings } from "@/lib/api";
import { initialFormState } from "@/lib/forms";
import { WEEKDAYS } from "@/lib/weekdays";

const TIME = "min-h-11 rounded-md border border-border-strong bg-surface px-2 text-base text-ink aria-invalid:border-danger-600";

/** When a kitchen takes collection orders. No open days means customers can't order. */
export function CollectionSettingsForm({ locationId, settings }: { locationId: string; settings: CollectionSettings }) {
  const [state, action, pending] = useActionState(saveCollectionSettingsAction.bind(null, locationId), initialFormState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      <div className="flex flex-col gap-3">
        {WEEKDAYS.map(({ weekday: d, name }) => {
          const saved = settings.hours.find((h) => h.weekday === d);
          const error = e[`opens-${d}`] ?? e[`closes-${d}`];
          const time = (field: "opens" | "closes", fallback: string) => (
            <input
              type="time"
              name={`${field}-${d}`}
              aria-label={`${name} ${field}`}
              defaultValue={v?.[`${field}-${d}`] ?? saved?.[field] ?? fallback}
              aria-invalid={e[`${field}-${d}`] ? true : undefined}
              aria-describedby={error ? `hours-${d}-error` : undefined}
              className={TIME}
            />
          );
          return (
            <fieldset key={d} className="flex flex-col gap-1">
              <legend className="sr-only">{name}</legend>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <label className="flex min-h-11 w-32 items-center gap-3 font-medium text-ink">
                  <input
                    type="checkbox"
                    name={`open-${d}`}
                    aria-label={`Open on ${name}`}
                    defaultChecked={v ? v[`open-${d}`] === "on" : saved !== undefined}
                    className="size-5 accent-primary-600"
                  />
                  {name}
                </label>
                {time("opens", "11:00")}
                <span className="text-ink-muted">to</span>
                {time("closes", "22:00")}
              </div>
              {error && (
                <p id={`hours-${d}-error`} className="text-sm font-semibold text-danger-700">
                  <span aria-hidden="true">! </span>
                  {error}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
      <TextField
        label="Preparation time (minutes)"
        name="leadMinutes"
        inputMode="numeric"
        hint="The soonest an order can be collected."
        defaultValue={v?.leadMinutes ?? settings.leadMinutes}
        error={e.leadMinutes}
      />
      <TextField
        label="Time between slots (minutes)"
        name="slotMinutes"
        inputMode="numeric"
        defaultValue={v?.slotMinutes ?? settings.slotMinutes}
        error={e.slotMinutes}
      />
      <TextField
        label="Days ahead customers can order"
        name="daysAhead"
        inputMode="numeric"
        hint="0 = today only, 1 = today and tomorrow."
        defaultValue={v?.daysAhead ?? settings.daysAhead}
        error={e.daysAhead}
      />
      <TextField
        label="Most orders per collection time"
        name="maxOrders"
        inputMode="numeric"
        hint="Customers can’t choose a time once it’s full. Leave empty for no limit."
        defaultValue={v?.maxOrders ?? settings.maxOrders ?? ""}
        error={e.maxOrders}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="font-semibold text-ink">More time when it’s busy</legend>
        <p className="text-sm text-ink-muted">For example: every 3 open orders add 5 minutes. With 9 open orders a new one takes 15 minutes longer. Leave both empty to always use the preparation time.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Every so many open orders" name="busyOrders" inputMode="numeric" defaultValue={v?.busyOrders ?? settings.busy?.orders ?? ""} error={e.busyOrders} />
          <TextField label="Add minutes" name="busyMinutes" inputMode="numeric" defaultValue={v?.busyMinutes ?? settings.busy?.minutes ?? ""} error={e.busyMinutes} />
        </div>
      </fieldset>
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save opening hours
        </Button>
      </div>
    </form>
  );
}
