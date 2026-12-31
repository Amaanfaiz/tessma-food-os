"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiRequest, type ApiFailure } from "@/lib/api";
import { textValues, type FormState } from "@/lib/forms";
import { OFFER_FIELDS, toOffer, type Offer, type OfferForm } from "@/lib/offers";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

const PATH = "/v1/marketing/campaigns";

/** No id = a new one. */
export async function saveOfferAction(id: string | null, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, OFFER_FIELDS) as OfferForm;
  const result = await apiRequest<Offer>(id ? `${PATH}/${encodeURIComponent(id)}` : PATH, { method: id ? "PUT" : "POST", token, body: toOffer(values) });
  if (!result.ok) return failed(result, values, prev);
  if (!id) redirect(`/staff/marketing/offers/${result.data.id}`);
  refresh();
  return { status: "saved", message: "Offer saved.", values, attempt: prev.attempt + 1 };
}

/** `now` comes from the button, not from an empty date, so nothing goes out by accident. */
export async function releaseOfferAction(id: string, now: boolean, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, ["day", "time"]);
  const result = await apiRequest<Offer>(`${PATH}/${encodeURIComponent(id)}/release`, { method: "POST", token, body: { at: now ? null : { day: values.day, time: values.time } } });
  if (!result.ok) {
    const state = failed(result, values, prev);
    // The API says "at.day" and "at.time".
    const details = Object.fromEntries(result.details.filter((d) => d.path.startsWith("at.")).map((d) => [d.path.slice(3), d.message]));
    return { ...state, fieldErrors: details };
  }
  refresh();
  return { status: "saved", attempt: prev.attempt + 1 };
}

export async function stopOfferAction(id: string, prev: FormState): Promise<FormState> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<Offer>(`${PATH}/${encodeURIComponent(id)}/stop`, { method: "POST", token });
  if (!result.ok) return failed(result, {}, prev);
  refresh();
  return { status: "saved", attempt: prev.attempt + 1 };
}

/** A conflict here is about the whole offer, not one field: show its own words. */
function failed(failure: ApiFailure, values: Record<string, string>, prev: FormState): FormState {
  const state = failedState(failure, values, prev);
  return failure.code === "conflict" ? { ...state, message: failure.message, fieldErrors: {} } : state;
}
