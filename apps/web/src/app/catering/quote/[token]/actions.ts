"use server";

import { refresh } from "next/cache";
import { apiRequest } from "@/lib/api";
import type { FormState } from "@/lib/forms";
import type { PublicQuote } from "@/lib/quotes";
import { TENANT } from "@/lib/storefront";

/** The link is the only key. The API checks that the quote can still be answered. */
export async function answerQuoteAction(token: string, prev: FormState, formData: FormData): Promise<FormState> {
  const answer = formData.get("answer") === "accepted" ? "accepted" : "declined";
  const result = await apiRequest<PublicQuote>(`/v1/storefront/${TENANT()}/catering-quotes/${encodeURIComponent(token)}/answer`, { method: "POST", body: { answer } });
  if (result.ok || result.status === 409) refresh(); // answered, or no longer open: the page says which
  return result.ok ? { status: "saved", attempt: prev.attempt + 1 } : { status: "error", message: "We couldn’t save your answer. Please try again.", attempt: prev.attempt + 1 };
}
