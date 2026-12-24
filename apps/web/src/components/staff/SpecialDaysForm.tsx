"use client";

import { useActionState, useState } from "react";
import { removeSpecialDayAction, saveSpecialDayAction } from "@/app/staff/actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import type { SpecialDay } from "@/lib/api";
import { calendarDay } from "@/lib/collection-text";
import { initialFormState, type FormState } from "@/lib/forms";

export const specialHours = ({ hours }: SpecialDay) => (hours ? `${hours.opens} to ${hours.closes}` : "Closed all day");

/** Dates when a kitchen is closed or has different hours, e.g. Christmas Day. */
export function SpecialDaysForm({ locationId, days }: { locationId: string; days: SpecialDay[] }) {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <DayList locationId={locationId} days={days} />
      <AddDay locationId={locationId} />
    </div>
  );
}

function DayList({ locationId, days }: { locationId: string; days: SpecialDay[] }) {
  const [state, action, pending] = useActionState(removeSpecialDayAction.bind(null, locationId), initialFormState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert state={state} />
      {days.length === 0 ? (
        <p className="text-ink-muted">None set. The normal opening hours apply every week.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {days.map((day) => (
            <li key={day.date} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
              <div>
                <p className="font-medium text-ink">{calendarDay(day.date)}</p>
                <p className="text-ink-muted">{specialHours(day)}</p>
                {day.affectedOrders > 0 && (
                  <p className="font-semibold text-danger-700">
                    <span aria-hidden="true">! </span>
                    {day.affectedOrders === 1 ? "1 order is" : `${day.affectedOrders} orders are`} already placed outside these hours. Call the
                    {day.affectedOrders === 1 ? " customer." : " customers."}
                  </p>
                )}
              </div>
              <Button type="submit" name="date" value={day.date} variant="remove" disabled={pending} aria-label={`Remove ${calendarDay(day.date)}`}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

function AddDay({ locationId }: { locationId: string }) {
  const [state, action, pending] = useActionState(saveSpecialDayAction.bind(null, locationId), initialFormState);
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-4">
      <h3 className="text-lg font-semibold text-ink">Add a date</h3>
      <FormAlert state={state} />
      <DayFields state={state} />
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save date
        </Button>
      </div>
    </form>
  );
}

function DayFields({ state: { values: v, fieldErrors: e = {} } }: { state: FormState }) {
  const [closed, setClosed] = useState(v ? v.closed === "on" : true);
  return (
    <>
      <TextField label="Date" name="date" type="date" hint="Saving a date again replaces it." defaultValue={v?.date} error={e.date} />
      <Checkbox
        name="closed"
        label="Closed all day"
        description="Untick to set different hours for this date."
        checked={closed}
        onChange={(event) => setClosed(event.target.checked)}
      />
      {!closed && (
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Opens" name="opens" type="time" defaultValue={v?.opens || "11:00"} error={e.opens} />
          <TextField label="Closes" name="closes" type="time" defaultValue={v?.closes || "22:00"} error={e.closes} />
        </div>
      )}
    </>
  );
}
