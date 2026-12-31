"use client";

import { useActionState } from "react";
import { changeDeliveryAction, saveDeliveryAreaAction } from "@/app/staff/delivery-actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { termsText, toAreaForm, type AreaForm as Values, type DeliveryArea, type DeliverySettings } from "@/lib/delivery";
import { initialFormState } from "@/lib/forms";

/** Where a kitchen delivers. No areas means no delivery. `canChangeAreas`: areas have fees, and prices are the admin's. */
export function DeliverySettingsForm({ locationId, settings: { paused, areas }, canChangeAreas }: { locationId: string; settings: DeliverySettings; canChangeAreas: boolean }) {
  const [state, action, pending] = useActionState(changeDeliveryAction.bind(null, locationId), initialFormState);
  const buttons = `delivery-buttons-${locationId}`;
  return (
    <div className="flex max-w-xl flex-col gap-6">
      {/* One form for the small buttons. The area forms can't be inside it, so the buttons name it. */}
      <form id={buttons} action={action} className="flex flex-col gap-3">
        <FormAlert state={state} />
        {areas.length === 0 ? (
          <p className="text-ink-muted">No areas yet, so this kitchen doesn’t deliver.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge tone={paused ? "warning" : "success"}>{paused ? "Delivery is paused" : "Delivery is on"}</Badge>
            <Button type="submit" name="paused" value={paused ? "off" : "on"} variant="secondary" disabled={pending}>
              {paused ? "Start delivery again" : "Pause delivery"}
            </Button>
          </div>
        )}
      </form>
      {areas.length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {areas.map((area) => (
            <li key={area.id} className="flex flex-col gap-1 py-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium break-words text-ink">{area.name}</p>
                  <p className="text-ink">{area.postcodes.join(", ")}</p>
                  <p className="text-ink-muted">{termsText(area)}</p>
                </div>
                {canChangeAreas && (
                  <Button type="submit" form={buttons} name="remove" value={area.id} variant="remove" disabled={pending} aria-label={`Remove ${area.name}`}>
                    Remove
                  </Button>
                )}
              </div>
              {canChangeAreas && (
                <details>
                  <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-primary-700 underline">
                    Change<span className="sr-only"> {area.name}</span>
                  </summary>
                  <div className="pt-2">
                    <AreaForm locationId={locationId} area={area} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {canChangeAreas ? (
        <div className="flex flex-col gap-4">
          <h3 className="text-lg font-semibold text-ink">Add an area</h3>
          <AreaForm locationId={locationId} area={null} />
        </div>
      ) : (
        <p className="text-sm text-ink-muted">Areas, fees and minimum orders are set by an admin.</p>
      )}
    </div>
  );
}

function AreaForm({ locationId, area }: { locationId: string; area: DeliveryArea | null }) {
  const [state, action, pending] = useActionState(saveDeliveryAreaAction.bind(null, locationId, area?.id ?? null), initialFormState);
  const v = (state.values as Values | undefined) ?? (area && toAreaForm(area));
  const field = (name: keyof Values, label: string, maxLength: number, hint?: string) => (
    <TextField
      label={label}
      name={name}
      hint={hint}
      maxLength={maxLength}
      inputMode={name.endsWith("Pence") ? "decimal" : name.endsWith("Minutes") ? "numeric" : undefined}
      defaultValue={v?.[name]}
      error={state.fieldErrors?.[name]}
    />
  );
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-4">
      <FormAlert state={state} />
      {field("name", "Area name", 60, "Only staff see this, for example “Near the kitchen”.")}
      {field("postcodes", "Postcode areas", 500, "The first part, like WA14, or a smaller piece, like WA14 1. Put commas between them.")}
      <div className="grid grid-cols-2 items-end gap-4">
        {field("feePence", "Delivery fee (£)", 7, "0 is free.")}
        {field("minOrderPence", "Minimum order (£)", 7, "0 is none.")}
        {field("minMinutes", "Shortest time (minutes)", 3)}
        {field("maxMinutes", "Longest time (minutes)", 3)}
      </div>
      <div>
        <Button type="submit" variant={area ? "secondary" : "primary"} loading={pending} loadingLabel="Saving…">
          {area ? "Save changes" : "Add area"}
        </Button>
      </div>
    </form>
  );
}
