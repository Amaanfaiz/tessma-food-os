"use client";

import { useActionState } from "react";
import { addTableAction, changeTableAction } from "@/app/staff/table-actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";
import type { Table } from "@/lib/tables";

/** The tables guests can eat at in this kitchen (ADR 0028). None = the waiter screen isn't used here. */
export function TablesForm({ locationId, tables }: { locationId: string; tables: Table[] }) {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      {tables.length > 0 && (
        <ul className="flex flex-col gap-4">
          {tables.map((t) => (
            <li key={t.id}>
              <TableRow locationId={locationId} table={t} />
            </li>
          ))}
        </ul>
      )}
      <AddTable locationId={locationId} />
    </div>
  );
}

function TableRow({ locationId, table }: { locationId: string; table: Table }) {
  const [state, action, pending] = useActionState(changeTableAction.bind(null, locationId, table.id), initialFormState);
  const { label } = table;
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-2">
      <FormAlert state={state} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-32 flex-1">
          <TextField label={`Name of table ${label}`} name="label" maxLength={10} defaultValue={state.values?.label ?? label} error={state.fieldErrors?.label} />
        </div>
        <div className="w-28">
          <TextField label={`Seats at ${label}`} name="seats" inputMode="numeric" maxLength={3} defaultValue={state.values?.seats ?? table.seats} error={state.fieldErrors?.seats} />
        </div>
        <Button type="submit" variant="secondary" loading={pending} loadingLabel="Saving…" aria-label={`Save table ${label}`}>
          Save
        </Button>
        <Button type="submit" name="active" value={table.isActive ? "off" : "on"} variant="secondary" disabled={pending} aria-label={`Switch ${table.isActive ? "off" : "on"} table ${label}`}>
          {table.isActive ? "Switch off" : "Switch on"}
        </Button>
      </div>
      {!table.isActive && (
        <p>
          <Badge tone="warning">Off: not on the waiter screen</Badge>
        </p>
      )}
    </form>
  );
}

function AddTable({ locationId }: { locationId: string }) {
  const [state, action, pending] = useActionState(addTableAction.bind(null, locationId), initialFormState);
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-3">
      <FormAlert state={state} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-32 flex-1">
          <TextField label="New table" name="label" hint="A number or a short name, e.g. 12" maxLength={10} defaultValue={state.values?.label} error={state.fieldErrors?.label} />
        </div>
        <div className="w-28">
          <TextField label="Seats" name="seats" inputMode="numeric" maxLength={3} defaultValue={state.values?.seats} error={state.fieldErrors?.seats} />
        </div>
        <Button type="submit" variant="secondary" loading={pending} loadingLabel="Adding…">
          Add table
        </Button>
      </div>
    </form>
  );
}
