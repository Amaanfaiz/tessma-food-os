"use server";

import { redirect } from "next/navigation";
import { apiRequest } from "@/lib/api";
import type { Feedback } from "@/lib/feedback";
import { textValues, type FormState } from "@/lib/forms";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

/** Marks one as dealt with. The list then says so, as the item itself may have left it. */
export async function handleFeedbackAction(feedbackId: string, view: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, ["note"]);
  const result = await apiRequest<Feedback>(`/v1/feedback/${encodeURIComponent(feedbackId)}/handled`, { method: "POST", token, body: values });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    return result.code === "conflict" ? { ...state, message: result.message, fieldErrors: {} } : state;
  }
  redirect(`/staff/feedback?view=${view === "all" ? "all" : "attention"}&done=${result.data.order.reference}`);
}
