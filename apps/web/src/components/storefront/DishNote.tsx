"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { MAX_NOTE } from "@/lib/basket";

/** A basket line's note for the kitchen: shown, and changed when asked. */
export function DishNote({
  dish,
  note = "",
  onSave,
  hint = "For example: no onions, less spicy. Tell us about allergies at the checkout.",
}: {
  dish: string;
  note?: string;
  onSave: (note: string) => void;
  hint?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 text-ink">
        {note && <p className="min-w-0 break-words">Note: {note}</p>}
        <button type="button" onClick={() => setDraft(note)} className="min-h-11 font-semibold text-primary-700 underline">
          {note ? "Change note" : "Add a note"}
          <span className="sr-only"> for {dish}</span>
        </button>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setDraft(null);
        onSave(draft);
      }}
    >
      <TextField
        label={`Note for the kitchen: ${dish}`}
        name="note"
        hint={hint}
        maxLength={MAX_NOTE}
        autoComplete="off"
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="flex gap-3">
        <Button type="submit">Save note</Button>
        <Button variant="secondary" onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
