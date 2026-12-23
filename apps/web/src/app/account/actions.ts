"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiRequest, type ApiFailure } from "@/lib/api";
import { afterSignIn, CUSTOMER_SIGN_IN_PATH, type Customer, type CustomerSession } from "@/lib/customer";
import { accountPath, clearCustomerCookie, getCustomerToken, setCustomerCookie } from "@/lib/customer-session";
import { formStateFromApi, textValues, type FormState } from "@/lib/forms";

/** Server actions are public endpoints: the API checks the session and every value again. Passwords never go back to a form. */
const secret = (formData: FormData, name: string) => String(formData.get(name) ?? ""); // not trimmed: spaces count
const problem = (fieldErrors: Record<string, string>, values: Record<string, string>, prev: FormState): FormState => ({
  status: "error",
  message: "Check the highlighted fields.",
  fieldErrors,
  values,
  attempt: prev.attempt + 1,
});

/** The boxes for offers. An empty box isn't sent by the browser, so it counts as no. */
const offersFrom = (formData: FormData) => ({
  version: String(formData.get("offersVersion") ?? ""),
  email: formData.get("offersEmail") === "yes",
  sms: formData.get("offersSms") === "yes",
});
const ticked = ({ email, sms }: { email: boolean; sms: boolean }) => ({ offersEmail: email ? "yes" : "", offersSms: sms ? "yes" : "" });

/** The text changed while the form was open: show the new one, with empty boxes. */
function wordingChanged(failure: ApiFailure, values: Record<string, string>, prev: FormState): FormState {
  refresh();
  return { status: "error", message: failure.message, values, attempt: prev.attempt + 1 };
}

async function tokenOrSignIn(): Promise<string> {
  return (await getCustomerToken()) ?? redirect(CUSTOMER_SIGN_IN_PATH);
}

function failed(failure: ApiFailure, values: Record<string, string>, prev: FormState): FormState {
  if (failure.status === 401) redirect(CUSTOMER_SIGN_IN_PATH);
  if (failure.status === 0 || failure.status >= 500) {
    return { status: "error", message: "We couldn’t save that just now. Please try again.", values, attempt: prev.attempt + 1 };
  }
  return formStateFromApi(failure, values, prev);
}

export async function signUpAction(prev: FormState, formData: FormData): Promise<FormState> {
  const values = textValues(formData, ["name", "email"]);
  const password = secret(formData, "password");
  const offers = offersFrom(formData);
  const result = await apiRequest<CustomerSession>(accountPath("/sign-up"), { method: "POST", body: { ...values, password, offers } });
  if (!result.ok) return result.code === "conflict" ? wordingChanged(result, values, prev) : failed(result, { ...values, ...ticked(offers) }, prev);
  await setCustomerCookie(result.data);
  redirect(afterSignIn(formData.get("next")));
}

export async function customerSignInAction(prev: FormState, formData: FormData): Promise<FormState> {
  const values = textValues(formData, ["email"]);
  const password = secret(formData, "password");
  const result = await apiRequest<CustomerSession>(accountPath("/sign-in"), { method: "POST", body: { ...values, password } });
  if (!result.ok) return formStateFromApi(result, values, prev); // 401 = wrong password here
  await setCustomerCookie(result.data);
  redirect(afterSignIn(formData.get("next")));
}

export async function customerSignOutAction(): Promise<void> {
  const token = await getCustomerToken();
  if (token) await apiRequest(accountPath("/sign-out"), { method: "POST", token }); // ends it on the server too
  await clearCustomerCookie();
  redirect(CUSTOMER_SIGN_IN_PATH);
}

export async function saveDetailsAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, ["name", "phone", "birthDay", "birthMonth"]);
  const { name, phone, birthDay, birthMonth } = values;
  if (Boolean(birthDay) !== Boolean(birthMonth)) {
    return problem(birthDay ? { birthMonth: "Choose a month too, or no day." } : { birthDay: "Choose a day too, or no month." }, values, prev);
  }
  const birthday = birthDay ? { day: Number(birthDay), month: Number(birthMonth) } : null;
  const result = await apiRequest<Customer>(accountPath(), { method: "PUT", token, body: { name, phone: phone || null, birthday } });
  if (!result.ok) {
    // The API says birthday.day; the form calls it birthDay.
    const details = result.details.map((d) => ({ ...d, path: d.path === "birthday.month" ? "birthMonth" : d.path.startsWith("birthday") ? "birthDay" : d.path }));
    return failed({ ...result, details }, values, prev);
  }
  return { status: "saved", message: "Details saved.", values, attempt: prev.attempt + 1 };
}

export async function saveOffersAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const offers = offersFrom(formData);
  const result = await apiRequest<Customer>(accountPath("/offers"), { method: "PUT", token, body: offers });
  if (!result.ok) return result.code === "conflict" ? wordingChanged(result, {}, prev) : failed(result, ticked(offers), prev);
  return { status: "saved", message: "Your choice is saved.", values: ticked(offers), attempt: prev.attempt + 1 };
}

export async function changeCustomerPasswordAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const body = { currentPassword: secret(formData, "currentPassword"), newPassword: secret(formData, "newPassword") };
  const result = await apiRequest(accountPath("/change-password"), { method: "POST", token, body });
  if (!result.ok) return failed(result, {}, prev);
  return { status: "saved", message: "Password changed. You’re signed out on your other devices.", attempt: prev.attempt + 1 };
}

export async function deleteAccountAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const result = await apiRequest(accountPath("/delete"), { method: "POST", token, body: { password: secret(formData, "password") } });
  if (!result.ok) return failed(result, {}, prev);
  await clearCustomerCookie();
  redirect("/account/deleted");
}
