"use client";

import { useActionState } from "react";
import { saveLoyaltyAction } from "@/app/staff/loyalty-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";
import { toLoyaltyForm, type LoyaltyForm as Values, type LoyaltyRules } from "@/lib/loyalty";

export function LoyaltyForm({ rules }: { rules: LoyaltyRules }) {
  const [state, action, pending] = useActionState(saveLoyaltyAction, initialFormState);
  const v = (state.values as Values | undefined) ?? toLoyaltyForm(rules);
  const field = (name: keyof Values, label: string, hint?: string) => (
    <TextField label={label} name={name} hint={hint} inputMode={name === "rewardPounds" ? "decimal" : "numeric"} required maxLength={8} defaultValue={v[name]} error={state.fieldErrors?.[name]} />
  );
  const group = (title: string, children: React.ReactNode) => (
    <fieldset className="rounded-lg border border-border bg-surface p-5">
      <legend className="px-1 text-lg font-semibold text-ink">{title}</legend>
      <div className="grid items-end gap-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-2xl flex-col gap-6">
      <FormAlert state={state} />
      <Checkbox
        name="isActive"
        label="Loyalty is on"
        description="Switched off, nobody earns or uses anything. Points people have are kept."
        defaultChecked={state.values ? state.values.isActive === "on" : rules.isActive}
      />
      {group(
        "Points",
        <>
          <div className="sm:col-span-2">{field("pointsPerPound", "Points for every £1 spent", "Added when the order is collected.")}</div>
          {field("rewardPoints", "Points for a reward")}
          {field("rewardPounds", "Pounds off for a reward")}
        </>,
      )}
      {group(
        "Birthday",
        <>
          {field("birthdayPercent", "Birthday: percent off", "Once a year. 0 is no offer.")}
          {field("birthdayDaysAround", "Days before and after", "0 is only the day itself.")}
        </>,
      )}
      {group(
        "Regular customers",
        <>
          {field("nthOrder", "Every how many orders", "5 is the 5th, 10th, 15th…")}
          {field("nthOrderPercent", "Regulars: percent off", "0 is no offer.")}
        </>,
      )}
      <p className="text-sm text-ink-muted">
        The birthday and regular-customer offers don’t add up: the customer gets the bigger one. Changes count from the next order.
      </p>
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save rules
        </Button>
      </div>
    </form>
  );
}
