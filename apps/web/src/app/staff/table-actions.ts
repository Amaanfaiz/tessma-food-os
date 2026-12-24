"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiRequest, type ApiFailure } from "@/lib/api";
import type { FormState } from "@/lib/forms";
import { SIGN_IN_PATH } from "@/lib/session";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";
import type { PaidBill, PayResult, RoundInput, RoundResult, TableFailure } from "@/lib/tables";
import type { TillReceipt } from "@/lib/till";

const tablesPath = (locationId: string, tableId?: string) => `/v1/locations/${encodeURIComponent(locationId)}/tables${tableId ? `/${encodeURIComponent(tableId)}` : ""}`;
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
/** Digits only; anything else goes to the API as it can't be a number, which then says what to enter. */
const number = (value: string) => (/^\d+$/.test(value) ? Number(value) : null);

export async function addTableAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = { label: text(formData, "label"), seats: text(formData, "seats") };
  const result = await apiRequest(tablesPath(locationId), { method: "POST", token, body: { label: values.label, seats: number(values.seats) } });
  if (!result.ok) return sameName(failedState(result, values, prev));
  refresh();
  return { status: "saved", message: `Table “${values.label}” added.`, attempt: prev.attempt + 1 };
}

/** Saves a table's name and seats, or switches it on or off with the `active` button. */
export async function changeTableAction(locationId: string, tableId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const active = formData.get("active");
  const values = { label: text(formData, "label"), seats: text(formData, "seats") };
  const body = active === null ? { label: values.label, seats: number(values.seats) } : { isActive: active === "on" };
  const result = await apiRequest(tablesPath(locationId, tableId), { method: "PATCH", token, body });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    return active === null ? sameName(state) : { ...state, message: result.message, fieldErrors: {} };
  }
  refresh();
  return { status: "saved", message: "Saved.", attempt: prev.attempt + 1 };
}

/** The shared helper files an "already used" answer under `slug`; a table only has a name. */
function sameName(state: FormState): FormState {
  const { slug, ...rest } = state.fieldErrors ?? {};
  return slug ? { ...state, fieldErrors: { ...rest, label: slug } } : state;
}

/** Sends dishes to the kitchen and puts them on the table's bill. Safe to repeat with the same key. */
export async function sendRoundAction(locationId: string, tableId: string, round: RoundInput): Promise<RoundResult> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<TillReceipt>(`${tablesPath(locationId, tableId)}/orders`, { method: "POST", token, body: round });
  if (!result.ok) return failed(result, "No connection. Try again: the order can’t be sent twice.");
  refresh();
  return { ok: true, order: result.data };
}

/** `method: null` frees a table where everything was cancelled. Safe to repeat. */
export async function payBillAction(locationId: string, tableId: string, billId: string, payment: { method: "cash" | "card" | null; expectedTotalPence: number }): Promise<PayResult> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<PaidBill>(`${tablesPath(locationId, tableId)}/bills/${encodeURIComponent(billId)}/payment`, { method: "POST", token, body: payment });
  if (!result.ok) return failed(result, "No connection. Try again: it can’t be paid twice.");
  refresh();
  return { ok: true, paid: result.data };
}

function failed(result: ApiFailure, offline: string): TableFailure {
  if (result.status === 401) redirect(SIGN_IN_PATH);
  if (result.status === 409) refresh(); // the table, the menu or the prices have changed: show them
  const details = result.details ?? [];
  return {
    ok: false,
    code: result.code,
    message: result.status === 0 ? offline : result.message,
    fieldErrors: result.code === "validation_failed" ? Object.fromEntries(details.map((d) => [d.path, d.message])) : undefined,
    orderId: result.code === "already_ordered" ? details.find((d) => d.path === "orderId")?.message : undefined,
  };
}
