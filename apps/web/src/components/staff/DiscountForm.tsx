"use client";

import { useActionState, useState } from "react";
import { createDiscountAction, updateDiscountAction } from "@/app/staff/discount-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { OFTEN, type DiscountForm as Values } from "@/lib/discounts";
import { initialFormState } from "@/lib/forms";

type Props = { /** Left out for a new code. */ saved?: { id: string; isActive: boolean }; initial: Values; kitchens: { id: string; name: string }[] };

export function DiscountForm({ saved, initial, kitchens }: Props) {
  const [state, action, pending] = useActionState(saved ? updateDiscountAction.bind(null, saved.id) : createDiscountAction, initialFormState);
  const [kind, setKind] = useState(initial.kind);
  const [often, setOften] = useState(initial.often);
  const { fieldErrors: e = {} } = state;
  const v = (state.values as (Values & { isActive?: string }) | undefined) ?? initial;
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      {!saved && (
        <TextField
          label="Code"
          name="code"
          hint="3 to 20 letters and digits, like SUMMER10. It can’t be changed later."
          defaultValue={v.code}
          error={e.code}
          required
          maxLength={20}
          autoComplete="off"
          spellCheck={false}
          className="uppercase"
        />
      )}
      <div className="grid items-end gap-5 sm:grid-cols-2">
        <SelectField label="Kind of discount" name="kind" defaultValue={v.kind} onChange={(event) => setKind(event.target.value)} error={e.kind}>
          <option value="percent">Percentage</option>
          <option value="amount">Fixed amount</option>
        </SelectField>
        <TextField label={kind === "amount" ? "Pounds off" : "Percent off"} name="value" inputMode="decimal" defaultValue={v.value} error={e.value} required maxLength={10} />
      </div>
      <TextField
        label={kind === "amount" ? "Minimum spend in pounds" : "Minimum spend in pounds (optional)"}
        name="minSpend"
        hint={kind === "amount" ? "More than the discount, so there is always something to pay." : undefined}
        inputMode="decimal"
        defaultValue={v.minSpend}
        error={e.minSpend}
        maxLength={10}
      />
      <div className="grid items-end gap-5 sm:grid-cols-2">
        <TextField label="First day" name="firstDay" type="date" defaultValue={v.firstDay} error={e.firstDay} required />
        <TextField label="Last day (optional)" name="lastDay" type="date" defaultValue={v.lastDay} error={e.lastDay} />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold text-ink">Time of day (optional)</legend>
        <p className="text-sm text-ink-muted">When customers must place the order, by the kitchen’s clock. Leave both empty for all day.</p>
        <div className="grid items-end gap-5 sm:grid-cols-2">
          <TextField label="From" name="from" type="time" defaultValue={v.from} error={e.from} />
          <TextField label="Until" name="until" type="time" defaultValue={v.until} error={e.until} />
        </div>
      </fieldset>
      {(kitchens.length > 1 || v.locationIds !== "") && (
        <fieldset className="flex flex-col" aria-describedby={e.locationIds ? "kitchens-error" : "kitchens-hint"}>
          <legend className="font-semibold text-ink">Kitchens (optional)</legend>
          <p id="kitchens-hint" className="text-sm text-ink-muted">
            Tick none for every kitchen.
          </p>
          {e.locationIds && (
            <p id="kitchens-error" className="text-sm font-semibold text-danger-700">
              <span aria-hidden="true">! </span>
              {e.locationIds}
            </p>
          )}
          {kitchens.map((k) => (
            <Checkbox key={k.id} name="locationIds" value={k.id} label={k.name} defaultChecked={v.locationIds.split(",").includes(k.id)} />
          ))}
        </fieldset>
      )}
      <div className="flex flex-col gap-2">
        <div className="grid items-end gap-5 sm:grid-cols-2">
          <SelectField label="Each customer may use it" name="often" defaultValue={v.often} onChange={(event) => setOften(event.target.value)}>
            {Object.entries(OFTEN).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectField>
          {often === "times" && <TextField label="Number of times" name="times" inputMode="numeric" required defaultValue={v.times} error={e.times} maxLength={3} />}
        </div>
        <p className="text-sm text-ink-muted">{often === "any" ? "Also for customers without an account." : "Customers must sign in to use it, so we know who used it."}</p>
      </div>
      <TextField
        label="How many orders may use it (optional)"
        name="maxUses"
        hint="By all customers together. Leave empty for no limit."
        inputMode="numeric"
        defaultValue={v.maxUses}
        error={e.maxUses}
        maxLength={6}
      />
      {saved && (
        <Checkbox
          name="isActive"
          label="Customers can use this code"
          description="Switch it off to stop it straight away. Orders already placed keep their discount."
          defaultChecked={state.values ? state.values.isActive === "on" : saved.isActive}
        />
      )}
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          {saved ? "Save changes" : "Create code"}
        </Button>
      </div>
    </form>
  );
}
