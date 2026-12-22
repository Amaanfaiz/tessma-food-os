import "server-only";
import { redirect } from "next/navigation";
import type { ApiFailure } from "./api";
import { formStateFromApi, type FormState } from "./forms";
import { getSessionToken, PASSWORD_PATH, SIGN_IN_PATH } from "./session";

/** Helpers for staff server actions (kept out of "use server" files so they aren't endpoints). */
export async function tokenOrSignIn(): Promise<string> {
  const token = await getSessionToken();
  if (!token) redirect(SIGN_IN_PATH);
  return token;
}

/** A failed API call as form state; an expired session goes to the sign-in page. */
export function failedState(failure: ApiFailure, values: Record<string, string>, prev: FormState): FormState {
  if (failure.status === 401) redirect(SIGN_IN_PATH);
  if (failure.code === "password_change_required") redirect(PASSWORD_PATH);
  return formStateFromApi(failure, values, prev);
}
