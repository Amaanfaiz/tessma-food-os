"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiRequest, type ApiResult, type Brand, type Location, type SignInData } from "@/lib/api";
import { formStateFromApi, textValues, type FormState } from "@/lib/forms";
import { clearSessionCookie, getSessionToken, setSessionCookie, SIGN_IN_PATH } from "@/lib/session";

/**
 * Server actions are public HTTP endpoints: each one checks the session itself, and the API
 * checks role and tenant again. Next.js rejects cross-site calls (origin check), covering CSRF.
 */

export async function signInAction(prev: FormState, formData: FormData): Promise<FormState> {
  const values = textValues(formData, ["email"]);
  const password = String(formData.get("password") ?? "");
  const fieldErrors: Record<string, string> = {};
  if (!values.email) fieldErrors.email = "Enter your email address.";
  if (!password) fieldErrors.password = "Enter your password.";
  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors, values, attempt: prev.attempt + 1 };
  }

  const result = await apiRequest<SignInData>("/v1/auth/sign-in", { method: "POST", body: { email: values.email, password } });
  if (!result.ok) return formStateFromApi(result, values, prev);
  await setSessionCookie(result.data.token, result.data.expiresAt);
  redirect("/staff");
}

export async function signOutAction(): Promise<void> {
  const token = await getSessionToken();
  if (token) await apiRequest("/v1/auth/sign-out", { method: "POST", token }); // ends it on the server too
  await clearSessionCookie();
  redirect(SIGN_IN_PATH);
}

async function tokenOrSignIn(): Promise<string> {
  const token = await getSessionToken();
  if (!token) redirect(SIGN_IN_PATH);
  return token;
}

function failed(result: Exclude<ApiResult<unknown>, { ok: true }>, values: Record<string, string>, prev: FormState): FormState {
  if (result.status === 401) redirect(SIGN_IN_PATH);
  return formStateFromApi(result, values, prev);
}

const BRAND_FIELDS = ["companyId", "name", "slug", "description", "primaryColor"] as const;

/** Creates a brand (brandId null) or updates one. */
export async function saveBrandAction(brandId: string | null, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, BRAND_FIELDS);
  const { companyId, ...fields } = values;
  const result = brandId
    ? await apiRequest<Brand>(`/v1/brands/${encodeURIComponent(brandId)}`, {
        method: "PATCH",
        token,
        body: { ...fields, isActive: formData.get("isActive") === "on" },
      })
    : await apiRequest<Brand>("/v1/brands", { method: "POST", token, body: { companyId, ...fields } });
  if (!result.ok) return failed(result, { ...values, isActive: formData.get("isActive") === "on" ? "on" : "" }, prev);
  redirect("/staff/brands");
}

const LOCATION_FIELDS = ["companyId", "name", "slug", "addressLine1", "city", "postcode", "timeZone"] as const;

/** Creates a location (locationId null) or updates one. */
export async function saveLocationAction(locationId: string | null, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, LOCATION_FIELDS);
  const { companyId, ...fields } = values;
  const result = locationId
    ? await apiRequest<Location>(`/v1/locations/${encodeURIComponent(locationId)}`, {
        method: "PATCH",
        token,
        body: { ...fields, isActive: formData.get("isActive") === "on" },
      })
    : await apiRequest<Location>("/v1/locations", { method: "POST", token, body: { companyId, ...fields } });
  if (!result.ok) return failed(result, { ...values, isActive: formData.get("isActive") === "on" ? "on" : "" }, prev);
  redirect(locationId ? "/staff/locations" : `/staff/locations/${result.data.id}`);
}

/** Sets exactly which brands trade at a location. */
export async function setLocationBrandsAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const brandIds = formData.getAll("brandIds").map(String);
  const result = await apiRequest<Location>(`/v1/locations/${encodeURIComponent(locationId)}/brands`, {
    method: "PUT",
    token,
    body: { brandIds },
  });
  if (!result.ok) return failed(result, {}, prev);
  refresh();
  return { status: "saved", message: "Brands at this location saved.", attempt: prev.attempt + 1 };
}
