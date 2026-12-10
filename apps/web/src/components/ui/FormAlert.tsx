import type { FormState } from "@/lib/forms";

/** The summary at the top of a form after submitting: errors as an alert, success as a status. */
export function FormAlert({ state }: { state: FormState }) {
  if (state.status === "idle" || !state.message) return null;
  return state.status === "error" ? (
    <p role="alert" className="rounded-md border border-danger-600/30 bg-danger-50 px-4 py-3 font-semibold text-danger-700">
      {state.message}
    </p>
  ) : (
    <p role="status" className="rounded-md bg-success-50 px-4 py-3 font-semibold text-success-700">
      {state.message}
    </p>
  );
}
