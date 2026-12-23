"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiRequest } from "@/lib/api";
import type { CustomerDetail, CustomerPage, OfferChannel, ViewKey } from "@/lib/customer-list";
import type { FormState } from "@/lib/forms";
import { SIGN_IN_PATH } from "@/lib/session";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

export type SearchResult = { ok: true; page: CustomerPage } | { ok: false; message: string };

/** What was typed goes in the body, never in a web address. The API checks who may, and every value. */
export async function searchCustomersAction(query: { view: ViewKey; search: string; cursor?: string }): Promise<SearchResult> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<CustomerPage>("/v1/customers/search", { method: "POST", token, body: query });
  if (result.ok) return { ok: true, page: result.data };
  if (result.status === 401) redirect(SIGN_IN_PATH);
  return { ok: false, message: result.details[0]?.message ?? "We couldn’t search just now. Please try again." };
}

export async function stopOffersAction(customerId: string, channel: OfferChannel, prev: FormState): Promise<FormState> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<CustomerDetail>(`/v1/customers/${encodeURIComponent(customerId)}/stop-offers`, { method: "POST", token, body: { channel } });
  if (!result.ok) return failedState(result, {}, prev);
  refresh();
  return { status: "saved", message: channel === "email" ? "Email offers stopped." : "Text offers stopped.", attempt: prev.attempt + 1 };
}
