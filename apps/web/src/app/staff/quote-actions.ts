"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiRequest, type ApiFailure } from "@/lib/api";
import type { EnquiryDetail } from "@/lib/catering";
import { textValues, type FormState } from "@/lib/forms";
import { fromItemForm, fromSettingsForm, ITEM_FIELDS, SETTINGS_FIELDS, toChoice, type CateringItem, type ItemForm, type QuoteChoice, type QuotePrice, type QuoteSettings, type SettingsForm } from "@/lib/quotes";
import { SIGN_IN_PATH } from "@/lib/session";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

type Refused = { ok: false; message: string; fieldErrors: Record<string, string> };
export type PreviewResult = { ok: true; price: QuotePrice } | Refused;

function refused(failure: ApiFailure): Refused {
  if (failure.status === 401) redirect(SIGN_IN_PATH);
  const fieldErrors: Record<string, string> = {};
  for (const { path, message } of failure.details) fieldErrors[path.split(".")[0]] ??= message;
  const message = failure.code === "validation_failed" ? "Check the highlighted fields." : failure.status === 409 ? failure.message : "That didn’t work just now. Please try again.";
  return { ok: false, message, fieldErrors };
}
const path = (enquiryId: string) => `/v1/catering-enquiries/${encodeURIComponent(enquiryId)}/quotes`;

/** Works out the price, saves nothing. */
export async function previewQuoteAction(enquiryId: string, choice: QuoteChoice): Promise<PreviewResult> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<QuotePrice>(`${path(enquiryId)}/preview`, { method: "POST", token, body: toChoice(choice) });
  return result.ok ? { ok: true, price: result.data } : refused(result);
}

export async function createQuoteAction(
  enquiryId: string,
  { choice, ...rest }: { choice: QuoteChoice; message: string; version: number; expectedTotalPence: number },
): Promise<{ ok: true } | Refused> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<EnquiryDetail>(path(enquiryId), { method: "POST", token, body: { ...toChoice(choice), ...rest } });
  refresh(); // also when refused: a colleague may have made one
  return result.ok ? { ok: true } : refused(result);
}

/** `item: null` = a new one. */
export async function saveItemAction(item: { id: string } | null, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const fields = textValues(formData, ITEM_FIELDS) as ItemForm;
  const isActive = formData.get("isActive") === "on";
  const values = { ...fields, isActive: isActive ? "on" : "" };
  const body = fromItemForm(fields);
  const result = item
    ? await apiRequest<CateringItem>(`/v1/catering-menu/items/${encodeURIComponent(item.id)}`, { method: "PUT", token, body: { ...body, isActive } })
    : await apiRequest<CateringItem>("/v1/catering-menu/items", { method: "POST", token, body: { kind: fields.kind, ...body } });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    const { pricePence, slug, ...others } = state.fieldErrors ?? {}; // a conflict can only be about the name
    return { ...state, fieldErrors: { ...others, ...(pricePence && { price: pricePence }), ...(slug && { name: slug }) } };
  }
  redirect("/staff/catering/packages");
}

export async function saveQuoteSettingsAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, SETTINGS_FIELDS) as SettingsForm;
  const result = await apiRequest<QuoteSettings>("/v1/catering-menu/settings", { method: "PUT", token, body: fromSettingsForm(values) });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    const { vatRateBps, ...others } = state.fieldErrors ?? {};
    return { ...state, fieldErrors: { ...others, ...(vatRateBps && { vatPercent: vatRateBps }) } };
  }
  refresh();
  return { status: "saved", message: "Rules saved. They count from the next quote.", values, attempt: prev.attempt + 1 };
}
