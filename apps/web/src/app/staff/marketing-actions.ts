"use server";

import { refresh } from "next/cache";
import { apiRequest } from "@/lib/api";
import { textValues, type FormState } from "@/lib/forms";
import { MARKETING_FIELDS, preparedText, toMarketingRule, type MarketingForm, type MarketingKind, type MarketingView } from "@/lib/marketing";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

export async function saveMarketingAction(kind: MarketingKind, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const isActive = formData.get("isActive") === "on";
  const fields = textValues(formData, MARKETING_FIELDS) as MarketingForm;
  const values = { ...fields, isActive: isActive ? "on" : "" };
  const result = await apiRequest<MarketingView>(`/v1/marketing/rules/${encodeURIComponent(kind)}`, { method: "PUT", token, body: toMarketingRule(fields, isActive) });
  if (!result.ok) return failedState(result, values, prev);
  refresh();
  return { status: "saved", message: "Message saved.", values, attempt: prev.attempt + 1 };
}

/** Prepares what is due now, instead of waiting for the timer. */
export async function runMarketingAction(prev: FormState): Promise<FormState> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<{ prepared: number }>("/v1/marketing/run", { method: "POST", token });
  if (!result.ok) return failedState(result, {}, prev);
  refresh();
  return { status: "saved", message: preparedText(result.data.prepared), attempt: prev.attempt + 1 };
}
