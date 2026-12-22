"use server";

import { apiRequest } from "@/lib/api";
import { ENQUIRY_FIELDS, toEnquiry, type EnquiryForm } from "@/lib/catering";
import { TENANT } from "@/lib/storefront";

export type EnquiryResult = { ok: true; reference: string } | { ok: false; message: string; fieldErrors: Record<string, string> };

/** Sends the catering form. Safe to repeat with the same key; the API checks everything. */
export async function sendEnquiryAction(idempotencyKey: string, input: EnquiryForm): Promise<EnquiryResult> {
  // A server action is a public endpoint: take only the fields we know, as text.
  const form = Object.fromEntries(ENQUIRY_FIELDS.map((f) => [f, typeof input?.[f] === "string" ? input[f].trim() : ""])) as EnquiryForm;
  const result = await apiRequest<{ reference: string }>(`/v1/storefront/${TENANT()}/catering-enquiries`, {
    method: "POST",
    body: { idempotencyKey, ...toEnquiry(form) },
  });
  if (result.ok) return { ok: true, reference: result.data.reference };
  const fieldErrors: Record<string, string> = {};
  for (const { path, message } of result.details) fieldErrors[path === "budgetPence" ? "budget" : path] ??= message;
  const message = result.code === "validation_failed" ? "Check the highlighted fields." : "We couldn’t send your enquiry. Please try again.";
  return { ok: false, message, fieldErrors };
}
