"use server";

import { refresh } from "next/cache";
import { apiRequest } from "@/lib/api";
import { textValues, type FormState } from "@/lib/forms";
import { LOYALTY_FIELDS, toLoyaltyRules, type LoyaltyForm, type LoyaltyRules } from "@/lib/loyalty";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

export async function saveLoyaltyAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const isActive = formData.get("isActive") === "on";
  const fields = textValues(formData, LOYALTY_FIELDS) as LoyaltyForm;
  const values = { ...fields, isActive: isActive ? "on" : "" };
  const result = await apiRequest<LoyaltyRules>("/v1/loyalty", { method: "PUT", token, body: toLoyaltyRules(fields, isActive) });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    const { rewardPence, ...rest } = state.fieldErrors ?? {};
    return { ...state, fieldErrors: { ...rest, ...(rewardPence && { rewardPounds: rewardPence }) } };
  }
  refresh();
  return { status: "saved", message: "Loyalty rules saved.", values, attempt: prev.attempt + 1 };
}
