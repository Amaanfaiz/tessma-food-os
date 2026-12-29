"use client";

import { useActionState } from "react";
import { runMarketingAction, saveMarketingAction } from "@/app/staff/marketing-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";
import { KINDS, toMarketingForm, type MarketingForm as Values, type MarketingRule } from "@/lib/marketing";

/** One automatic message: when it goes, and its words. */
export function MarketingForm({ rule, codes }: { rule: MarketingRule; codes: { id: string; code: string }[] }) {
  const [state, action, pending] = useActionState(saveMarketingAction.bind(null, rule.kind), initialFormState);
  const { fieldErrors: e = {} } = state;
  const v = (state.values as Values | undefined) ?? toMarketingForm(rule);
  const kind = KINDS[rule.kind];
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-5">
      <FormAlert state={state} />
      <Checkbox
        name="isActive"
        label={`“${kind.label}” is on`}
        description="Prepares messages by itself, about every 15 minutes."
        defaultChecked={state.values ? state.values.isActive === "on" : rule.isActive}
      />
      <TextField label={kind.days} name="days" hint={`${rule.daysRange.min} to ${rule.daysRange.max}.`} inputMode="numeric" required maxLength={4} defaultValue={v.days} error={e.days} />
      <TextField label="Subject of the email" name="subject" required maxLength={80} autoComplete="off" defaultValue={v.subject} error={e.subject} />
      <TextField label="Text" name="text" multiline required maxLength={300} hint={`Up to 300 characters. ${kind.words}`} defaultValue={v.text} error={e.text} />
      <SelectField label="Discount code for {code} (optional)" name="discountId" defaultValue={v.discountId} error={e.discountId}>
        <option value="">No code</option>
        {codes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.code}
          </option>
        ))}
      </SelectField>
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save message
        </Button>
      </div>
    </form>
  );
}

export function RunMarketing() {
  const [state, action, pending] = useActionState(runMarketingAction, initialFormState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant="secondary" loading={pending} loadingLabel="Preparing…">
        Prepare now
      </Button>
      <FormAlert state={state} />
    </form>
  );
}
