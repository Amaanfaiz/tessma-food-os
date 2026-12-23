"use server";

import { refresh, updateTag } from "next/cache";
import { apiRequest, type ApiResult } from "@/lib/api";
import { AREA_FIELDS, toAreaInput, type AreaForm, type DeliverySettings } from "@/lib/delivery";
import { textValues, type FormState } from "@/lib/forms";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";
import { STOREFRONT_TAG } from "@/lib/storefront-tag";

const inLocation = (locationId: string, rest: string) => `/v1/locations/${encodeURIComponent(locationId)}/${rest}`;

function done(result: ApiResult<DeliverySettings>, message: string, values: Record<string, string>, prev: FormState): FormState {
  if (!result.ok) {
    const state = failedState(result, values, prev);
    // The shared helper files a conflict under `slug`; here it is about the whole list.
    return result.code === "conflict" ? { ...state, message: result.message, fieldErrors: {} } : state;
  }
  updateTag(STOREFRONT_TAG); // the shop page says whether we deliver
  refresh();
  return { status: "saved", message, attempt: prev.attempt + 1 };
}

/** Adds an area, or saves one (`areaId`). */
export async function saveDeliveryAreaAction(locationId: string, areaId: string | null, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, AREA_FIELDS) as AreaForm;
  const body = toAreaInput(values);
  const result = areaId
    ? await apiRequest<DeliverySettings>(`/v1/delivery-areas/${encodeURIComponent(areaId)}`, { method: "PUT", token, body })
    : await apiRequest<DeliverySettings>(inLocation(locationId, "delivery-areas"), { method: "POST", token, body });
  return done(result, `“${values.name}” saved.`, values, prev);
}

/** The buttons outside the area forms: `remove` = an area's id, `paused` = on or off. */
export async function changeDeliveryAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const { remove, paused } = textValues(formData, ["remove", "paused"]);
  if (remove) {
    const result = await apiRequest<DeliverySettings>(`/v1/delivery-areas/${encodeURIComponent(remove)}`, { method: "DELETE", token });
    // Already gone (removed in another tab): that is what was asked for.
    if (!result.ok && result.code === "not_found") refresh();
    else return done(result, "Area removed.", {}, prev);
    return { status: "saved", message: "Area removed.", attempt: prev.attempt + 1 };
  }
  if (paused !== "on" && paused !== "off") return { status: "error", message: "Choose what to change.", attempt: prev.attempt + 1 };
  const body = { paused: paused === "on" };
  const result = await apiRequest<DeliverySettings>(inLocation(locationId, "delivery"), { method: "PUT", token, body });
  return done(result, body.paused ? "Delivery is paused. Customers can still collect." : "Delivery is on again.", {}, prev);
}
