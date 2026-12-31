"use server";

import { redirect } from "next/navigation";
import { apiRequest, type ApiFailure } from "@/lib/api";
import { DISCOUNT_FIELDS, toSettings, type Discount, type DiscountForm } from "@/lib/discounts";
import { textValues, type FormState } from "@/lib/forms";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

const read = (formData: FormData) => ({ ...textValues(formData, DISCOUNT_FIELDS), locationIds: formData.getAll("locationIds").join(",") }) as DiscountForm;

export async function createDiscountAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = read(formData);
  const result = await apiRequest<Discount>("/v1/discounts", { method: "POST", token, body: { code: values.code, ...toSettings(values, true) } });
  if (!result.ok) return failed(result, values, prev);
  redirect("/staff/discounts");
}

export async function updateDiscountAction(discountId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const isActive = formData.get("isActive") === "on";
  const values = { ...read(formData), isActive: isActive ? "on" : "" };
  const result = await apiRequest<Discount>(`/v1/discounts/${encodeURIComponent(discountId)}`, { method: "PUT", token, body: toSettings(values, isActive) });
  if (!result.ok) return failed(result, values, prev);
  redirect("/staff/discounts");
}

/** The API's field names → the form's. A conflict can only be about the code. */
function failed(failure: ApiFailure, values: Record<string, string>, prev: FormState): FormState {
  const state = failedState(failure, values, prev);
  const { minSpendPence, slug, hours, maxUsesPerCustomer, ...rest } = state.fieldErrors ?? {};
  return { ...state, fieldErrors: { ...rest, ...(minSpendPence && { minSpend: minSpendPence }), ...(slug && { code: slug }), ...(hours && { until: hours }), ...(maxUsesPerCustomer && { times: maxUsesPerCustomer }) } };
}
