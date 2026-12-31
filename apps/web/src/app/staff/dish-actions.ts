"use server";

import { refresh, updateTag } from "next/cache";
import { apiRequest, type ApiResult } from "@/lib/api";
import { textValues, type FormState } from "@/lib/forms";
import { parsePounds } from "@/lib/money";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";
import { STOREFRONT_TAG } from "@/lib/storefront-tag";

/** One kitchen's dishes (ADR 0044). The API checks the role and whose kitchen it is. */

type Answer = { ok: true } | { ok: false; message: string };
const enc = encodeURIComponent;
const dishPath = (locationId: string, productId: string, what: string) => `/v1/locations/${enc(locationId)}/dishes/${enc(productId)}/${what}`;

/** Also after a refusal: somebody else may have been first, and the page should show it. */
function answer(result: ApiResult<unknown>): Answer {
  updateTag(STOREFRONT_TAG); // customers see it at once
  refresh();
  if (result.ok) return { ok: true };
  if (result.status === 401) return { ok: false, message: "You’ve been signed out. Sign in again." };
  return { ok: false, message: result.status === 0 ? "No connection. Nothing was changed. Try again." : result.message };
}

export async function setSoldOutAction(locationId: string, productId: string, soldOut: boolean): Promise<Answer> {
  const token = await tokenOrSignIn();
  return answer(await apiRequest(dishPath(locationId, productId, "sold-out"), { method: "PUT", token, body: { soldOut } }));
}

/** The typed price, or the brand's own when that button was pressed. */
export async function askPriceAction(locationId: string, productId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, ["price"]);
  const pricePence = formData.get("use") === "brand" ? null : parsePounds(values.price);
  if (pricePence === null && formData.get("use") !== "brand") {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: { price: "Enter the price in pounds and pence, like 8.95." }, values, attempt: prev.attempt + 1 };
  }
  const result = await apiRequest(dishPath(locationId, productId, "price"), { method: "PUT", token, body: { pricePence } });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    if (result.code === "conflict") return { ...state, message: result.message, fieldErrors: {} };
    if (state.fieldErrors?.pricePence) state.fieldErrors.price = state.fieldErrors.pricePence; // the form calls it price
    return state;
  }
  refresh(); // customers pay the old price until the morning
  return { status: "saved", attempt: prev.attempt + 1 };
}

export async function withdrawPriceAction(locationId: string, productId: string): Promise<Answer> {
  const token = await tokenOrSignIn();
  return answer(await apiRequest(dishPath(locationId, productId, "price"), { method: "DELETE", token }));
}

export async function decidePriceAction(requestId: string, approve: boolean): Promise<Answer> {
  const token = await tokenOrSignIn();
  return answer(await apiRequest(`/v1/price-requests/${enc(requestId)}/decision`, { method: "POST", token, body: { approve } }));
}
