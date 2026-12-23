"use client";

import { useActionState, useState } from "react";
import { saveItemAction, saveQuoteSettingsAction } from "@/app/staff/quote-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";
import { ITEM_KINDS, toItemForm, toSettingsForm, type CateringItem, type ItemForm, type QuoteSettings, type SettingsForm } from "@/lib/quotes";

const EMPTY: ItemForm = { kind: "package", name: "", description: "", price: "", minGuests: "10" };

export function CateringItemForm({ item }: { /** Left out for a new one. */ item?: CateringItem }) {
  const [state, action, pending] = useActionState(saveItemAction.bind(null, item ? { id: item.id } : null), initialFormState);
  const { fieldErrors: e = {} } = state;
  const v = (state.values as ItemForm | undefined) ?? (item ? toItemForm(item) : EMPTY);
  const [kind, setKind] = useState(v.kind);
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      {item ? (
        <input type="hidden" name="kind" value={item.kind} />
      ) : (
        <SelectField label="What is it?" name="kind" defaultValue={v.kind} onChange={(event) => setKind(event.target.value)} error={e.kind}>
          {Object.entries(ITEM_KINDS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      )}
      <TextField label="Name" name="name" required maxLength={80} defaultValue={v.name} error={e.name} />
      <TextField label="Description (optional)" name="description" hint="The customer reads it on the quote." multiline maxLength={300} defaultValue={v.description} error={e.description} />
      <TextField label={kind === "fixed" ? "Price in pounds" : "Price per guest in pounds"} name="price" hint="Including VAT." inputMode="decimal" required maxLength={10} defaultValue={v.price} error={e.price} />
      {kind === "package" && <TextField label="Fewest guests" name="minGuests" inputMode="numeric" required maxLength={6} defaultValue={v.minGuests} error={e.minGuests} />}
      {item && (
        <Checkbox
          name="isActive"
          label="Can be chosen for new quotes"
          description="Quotes that were already made don’t change."
          defaultChecked={state.values ? state.values.isActive === "on" : item.isActive}
        />
      )}
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          {item ? "Save changes" : "Add it"}
        </Button>
      </div>
    </form>
  );
}

export function QuoteSettingsForm({ settings }: { settings: QuoteSettings }) {
  const [state, action, pending] = useActionState(saveQuoteSettingsAction, initialFormState);
  const { fieldErrors: e = {} } = state;
  const v = (state.values as SettingsForm | undefined) ?? toSettingsForm(settings);
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-5">
      <FormAlert state={state} />
      <div className="grid items-end gap-5 sm:grid-cols-3">
        <TextField label="Deposit (%)" name="depositPercent" inputMode="numeric" required maxLength={5} defaultValue={v.depositPercent} error={e.depositPercent} />
        <TextField label="Days to answer" name="validDays" inputMode="numeric" required maxLength={3} defaultValue={v.validDays} error={e.validDays} />
        <TextField label="VAT rate (%)" name="vatPercent" inputMode="decimal" required maxLength={6} defaultValue={v.vatPercent} error={e.vatPercent} />
      </div>
      <div>
        <Button type="submit" variant="secondary" loading={pending} loadingLabel="Saving…">
          Save rules
        </Button>
      </div>
    </form>
  );
}
