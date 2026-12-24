"use client";

import { useActionState } from "react";
import { addStationAction, saveStationRoutesAction, updateStationAction } from "@/app/staff/order-actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";
import type { StationSetup } from "@/lib/order-types";

/** The kitchen's stations, and which one cooks each menu category. */
export function StationsForm({ locationId, setup }: { locationId: string; setup: StationSetup }) {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      {setup.stations.length > 0 && (
        <ul className="flex flex-col gap-4">
          {setup.stations.map((s) => (
            <li key={s.id}>
              <StationRow station={s} />
            </li>
          ))}
        </ul>
      )}
      <AddStation locationId={locationId} />
      {setup.stations.length > 0 && setup.categories.length > 0 && <Routes locationId={locationId} setup={setup} />}
    </div>
  );
}

function StationRow({ station }: { station: StationSetup["stations"][number] }) {
  const [state, action, pending] = useActionState(updateStationAction.bind(null, station.id), initialFormState);
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-2">
      <FormAlert state={state} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1">
          <TextField label={`Name of ${station.name}`} name="name" maxLength={40} defaultValue={state.values?.name || station.name} error={state.fieldErrors?.name} />
        </div>
        <Button type="submit" variant="secondary" loading={pending} loadingLabel="Saving…" aria-label={`Save name of ${station.name}`}>
          Save
        </Button>
        <Button
          type="submit"
          name="active"
          value={station.isActive ? "off" : "on"}
          variant="secondary"
          disabled={pending}
          aria-label={station.isActive ? `Switch off ${station.name}` : `Switch on ${station.name}`}
        >
          {station.isActive ? "Switch off" : "Switch on"}
        </Button>
      </div>
      {!station.isActive && (
        <p>
          <Badge tone="warning">Off: its dishes show under “No station”</Badge>
        </p>
      )}
    </form>
  );
}

function AddStation({ locationId }: { locationId: string }) {
  const [state, action, pending] = useActionState(addStationAction.bind(null, locationId), initialFormState);
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-3">
      <FormAlert state={state} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1">
          <TextField label="New station" name="name" hint="e.g. Grill, Fryer, Cold" maxLength={40} defaultValue={state.values?.name} error={state.fieldErrors?.name} />
        </div>
        <Button type="submit" variant="secondary" loading={pending} loadingLabel="Adding…">
          Add station
        </Button>
      </div>
    </form>
  );
}

function Routes({ locationId, setup }: { locationId: string; setup: StationSetup }) {
  const [state, action, pending] = useActionState(saveStationRoutesAction.bind(null, locationId), initialFormState);
  return (
    <form key={state.attempt} action={action} className="flex flex-col gap-4">
      <h3 className="text-lg font-semibold text-ink">Who cooks what</h3>
      <FormAlert state={state} />
      {setup.categories.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`category-${c.id}`} className="font-medium text-ink">
            {c.brandName}: {c.name}
          </label>
          <select
            id={`category-${c.id}`}
            name={`category-${c.id}`}
            defaultValue={c.stationId ?? ""}
            className="min-h-11 w-48 rounded-md border border-border-strong bg-surface px-3 text-base text-ink"
          >
            <option value="">No station</option>
            {setup.stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {!s.isActive && " (off)"}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save who cooks what
        </Button>
      </div>
    </form>
  );
}
