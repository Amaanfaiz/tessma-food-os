"use client";

import { useActionState } from "react";
import { updateEnquiryAction } from "@/app/staff/catering-actions";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { ENQUIRY_STATUS, type EnquiryStatus } from "@/lib/catering";
import { initialFormState } from "@/lib/forms";

const CHOICES = ["contacted", "won", "lost"] as const;

export function EnquiryUpdateForm({ enquiryId, status }: { enquiryId: string; status: EnquiryStatus }) {
  const [state, action, pending] = useActionState(updateEnquiryAction.bind(null, enquiryId), initialFormState);
  const { values: v, fieldErrors: e = {} } = state;
  return (
    <form key={`${state.attempt}-${status}`} action={action} noValidate className="flex flex-col gap-4">
      <FormAlert state={state} />
      <SelectField label="Status" name="status" defaultValue={v?.status ?? (status === "new" ? "contacted" : status)} error={e.status}>
        {CHOICES.map((s) => (
          <option key={s} value={s}>
            {ENQUIRY_STATUS[s].label}
          </option>
        ))}
      </SelectField>
      <TextField label="Note" name="note" hint="Only staff see it." multiline maxLength={1000} defaultValue={v?.note} error={e.note} />
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save update
        </Button>
      </div>
    </form>
  );
}
