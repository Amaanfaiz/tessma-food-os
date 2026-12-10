"use client";

import { useActionState } from "react";
import { createCategoryAction } from "@/app/staff/menu-actions";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";

export function CategoryAddForm({ brandId }: { brandId: string }) {
  const [state, action, pending] = useActionState(createCategoryAction.bind(null, brandId), initialFormState);
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-3">
      <FormAlert state={state} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <TextField label="New category" name="name" hint="e.g. Burgers, Sides, Drinks" required maxLength={80} error={state.fieldErrors?.name} />
        </div>
        <Button type="submit" variant="secondary" loading={pending} loadingLabel="Adding…">
          Add category
        </Button>
      </div>
    </form>
  );
}
