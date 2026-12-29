"use client";

import { useActionState } from "react";
import { saveModifierAction, saveModifierGroupAction } from "@/app/staff/menu-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { ALLERGENS, allergenLabel, type Allergen } from "@/lib/allergens";
import type { Modifier, ModifierGroup } from "@/lib/api";
import { initialFormState } from "@/lib/forms";
import { penceToInput } from "@/lib/money";

/** Name and choice limits of an option group, e.g. "Choose a size": min 1, max 1. */
export function ModifierGroupForm({ brandId, group }: { brandId: string; group?: ModifierGroup }) {
  const [state, action, pending] = useActionState(saveModifierGroupAction.bind(null, brandId, group?.id ?? null), initialFormState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      <TextField label="Name" name="name" hint="What customers see, e.g. Choose a size" required maxLength={80} defaultValue={v?.name ?? group?.name} error={e.name} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Minimum choices"
          name="minSelect"
          inputMode="numeric"
          hint="0 = optional, 1 = required"
          required
          defaultValue={v?.minSelect ?? String(group?.minSelect ?? 0)}
          error={e.minSelect}
        />
        <TextField
          label="Maximum choices"
          name="maxSelect"
          inputMode="numeric"
          hint="1 = pick one"
          required
          defaultValue={v?.maxSelect ?? String(group?.maxSelect ?? 1)}
          error={e.maxSelect}
        />
      </div>
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          {group ? "Save group" : "Create group"}
        </Button>
      </div>
    </form>
  );
}

/** Adds an option (no `modifier`) or edits one: name, extra cost, available. */
export function ModifierForm({ groupId, modifier }: { groupId: string; modifier?: Modifier }) {
  const [state, action, pending] = useActionState(saveModifierAction.bind(null, groupId, modifier?.id ?? null), initialFormState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  const original = [...(modifier?.allergens ?? [])].sort();
  const allergens = v?.allergens === undefined ? original : v.allergens.split(",");
  const label = modifier ? `option ${modifier.name}` : "new option";
  return (
    <form key={state.attempt} action={action} noValidate aria-label={modifier ? `Edit ${label}` : "Add an option"} className="flex flex-col gap-3">
      <FormAlert state={state} />
      <div className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
        <TextField label="Option name" name="name" required maxLength={80} defaultValue={v?.name ?? modifier?.name} error={e.name} />
        <TextField
          label="Extra cost (£)"
          name="priceDelta"
          inputMode="decimal"
          defaultValue={v?.priceDelta ?? (modifier ? penceToInput(modifier.priceDeltaPence) : "0.00")}
          error={e.priceDelta}
        />
        <Button type="submit" variant={modifier ? "secondary" : "primary"} loading={pending} loadingLabel="Saving…" aria-label={modifier ? `Save ${label}` : undefined}>
          {modifier ? "Save" : "Add option"}
        </Button>
      </div>
      <input type="hidden" name="originalAllergens" value={original.join(",")} />
      <details open={!!e.allergensConfirmed}>
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-ink">
          <span className="font-medium">Allergens this option adds:</span> {original.length > 0 ? original.map(allergenLabel).join(", ") : "none"}
        </summary>
        <div className="grid gap-x-6 sm:grid-cols-2">
          {(Object.keys(ALLERGENS) as Allergen[]).map((key) => (
            <Checkbox key={key} name="allergens" value={key} label={ALLERGENS[key]} defaultChecked={allergens.includes(key)} />
          ))}
        </div>
        <div className="mt-2 border-t border-border pt-3">
          {e.allergensConfirmed && (
            <p role="alert" className="mb-1 text-sm font-semibold text-danger-700">
              <span aria-hidden="true">! </span>
              {e.allergensConfirmed}
            </p>
          )}
          <Checkbox name="allergensConfirmed" label="I have checked these allergens against the recipe" description="Needed only when you change the allergens." defaultChecked={v?.allergensConfirmed === "on"} />
        </div>
      </details>
      {modifier && <Checkbox name="isAvailable" label="Available" defaultChecked={modifier.isAvailable} />}
    </form>
  );
}
