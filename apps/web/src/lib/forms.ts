import type { ApiFailure } from "./api";

/** What a server action hands back to its form (useActionState). */
export type FormState = {
  status: "idle" | "error" | "saved";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** What the person typed, so a failed submit doesn't wipe the form. Never passwords. */
  values?: Record<string, string>;
  /** Changes on every submit: remounts the form so it shows `values`. */
  attempt: number;
};

export const initialFormState: FormState = { status: "idle", attempt: 0 };

/** Turns an API error into messages next to the right fields, plus a summary at the top. */
export function formStateFromApi(failure: ApiFailure, values: Record<string, string>, prev: FormState): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of failure.details) {
    const field = issue.path.split(".")[0];
    if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  if (failure.code === "conflict") fieldErrors.slug = failure.message;

  const message =
    Object.keys(fieldErrors).length > 0
      ? "Check the highlighted fields."
      : failure.code === "forbidden"
        ? "Your role can’t make this change. Ask an admin."
        : failure.details[0]?.message ?? failure.message;
  return { status: "error", message, fieldErrors, values, attempt: prev.attempt + 1 };
}

/** The text fields of a form, trimmed. Checkboxes are read separately. */
export function textValues(formData: FormData, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, String(formData.get(name) ?? "").trim()]));
}
