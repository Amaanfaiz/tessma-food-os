"use client";

import { useActionState } from "react";
import { handleFeedbackAction } from "@/app/staff/feedback-actions";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";

export function HandleFeedbackForm({ feedbackId, view, reference }: { feedbackId: string; view: string; reference: string }) {
  const [state, action, pending] = useActionState(handleFeedbackAction.bind(null, feedbackId, view), initialFormState);
  return (
    <form key={state.attempt} action={action} noValidate className="mt-2 flex flex-col gap-3 border-t border-border pt-3">
      <FormAlert state={state} />
      <TextField label="What did you do about it? (optional)" name="note" multiline maxLength={1000} defaultValue={state.values?.note} error={state.fieldErrors?.note} />
      <div>
        <Button type="submit" variant="secondary" loading={pending} loadingLabel="Saving…">
          Mark as dealt with<span className="sr-only">, order {reference}</span>
        </Button>
      </div>
    </form>
  );
}
