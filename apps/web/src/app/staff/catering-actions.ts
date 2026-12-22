"use server";

import { refresh } from "next/cache";
import { apiRequest } from "@/lib/api";
import type { EnquiryDetail } from "@/lib/catering";
import { textValues, type FormState } from "@/lib/forms";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

/** Records what was done with an enquiry: a status, a note, or both. The API checks who may. */
export async function updateEnquiryAction(enquiryId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, ["status", "note"]);
  const result = await apiRequest<EnquiryDetail>(`/v1/catering-enquiries/${encodeURIComponent(enquiryId)}/updates`, { method: "POST", token, body: values });
  if (!result.ok) return failedState(result, values, prev);
  refresh();
  return { status: "saved", message: "Saved.", attempt: prev.attempt + 1 };
}
