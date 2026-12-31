"use server";

import { refresh, updateTag } from "next/cache";
import { STOREFRONT_TAG } from "@/lib/storefront-tag";
import { redirect } from "next/navigation";
import { apiRequest, type Brand, type CollectionSettings, type Location, type SignInData, type SpecialDay } from "@/lib/api";
import { calendarDay } from "@/lib/collection-text";
import { formStateFromApi, textValues, type FormState } from "@/lib/forms";
import { clearSessionCookie, getSessionToken, PASSWORD_PATH, setSessionCookie, SIGN_IN_PATH } from "@/lib/session";
import { failedState as failed, tokenOrSignIn } from "@/lib/staff-action";
import { WEEKDAYS } from "@/lib/weekdays";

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
  // Straight there, not by way of /staff: Next.js keeps that page hidden, and it would send them back here after the change.
  redirect(result.data.user.mustChangePassword ? PASSWORD_PATH : "/staff");
}

export async function signOutAction(): Promise<void> {
  const token = await getSessionToken();
  if (token) await apiRequest("/v1/auth/sign-out", { method: "POST", token }); // ends it on the server too
  await clearSessionCookie();
  redirect(SIGN_IN_PATH);
}

const BRAND_FIELDS = ["companyId", "name", "slug", "description", "primaryColor", "picture", "photo"] as const;

/** Creates a brand (brandId null) or updates one. */
export async function saveBrandAction(brandId: string | null, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, BRAND_FIELDS);
  const { companyId, picture, photo, ...rest } = values;
  const fields = { ...rest, picture: picture || null, photo: photo || null };
  const result = brandId
    ? await apiRequest<Brand>(`/v1/brands/${encodeURIComponent(brandId)}`, {
        method: "PATCH",
        token,
        body: { ...fields, isActive: formData.get("isActive") === "on" },
      })
    : await apiRequest<Brand>("/v1/brands", { method: "POST", token, body: { companyId, ...fields } });
  if (!result.ok) return failed(result, { ...values, isActive: formData.get("isActive") === "on" ? "on" : "" }, prev);
  updateTag(STOREFRONT_TAG);
  redirect("/staff/brands");
}

const LOCATION_FIELDS = ["companyId", "name", "slug", "addressLine1", "city", "postcode", "phone", "timeZone"] as const;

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
  updateTag(STOREFRONT_TAG);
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
  updateTag(STOREFRONT_TAG);
  refresh();
  return { status: "saved", message: "Brands at this location saved.", attempt: prev.attempt + 1 };
}

const RULE_FIELDS = ["leadMinutes", "slotMinutes", "daysAhead"] as const;

/** Opening hours and collection rules, saved together. Days without a tick are closed. */
export async function saveCollectionSettingsAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, [...RULE_FIELDS, "maxOrders", "busyOrders", "busyMinutes", ...WEEKDAYS.flatMap(({ weekday: d }) => [`open-${d}`, `opens-${d}`, `closes-${d}`])]);
  const open = WEEKDAYS.filter(({ weekday }) => values[`open-${weekday}`] === "on");
  const whole = (text: string) => (/^\d{1,4}$/.test(text) ? Number(text) : null); // null → the API names the field
  const result = await apiRequest<CollectionSettings>(`/v1/locations/${encodeURIComponent(locationId)}/collection-settings`, {
    method: "PUT",
    token,
    body: {
      ...Object.fromEntries(RULE_FIELDS.map((f) => [f, whole(values[f])])),
      // Empty = no limit. Anything else that isn't a number is sent as 0, which the API refuses: never as "no limit".
      maxOrders: values.maxOrders === "" ? null : (whole(values.maxOrders) ?? 0),
      // Both empty = no rule. Only one of them: the other is sent as 0, so the API names it.
      busy: values.busyOrders === "" && values.busyMinutes === "" ? null : { orders: whole(values.busyOrders) ?? 0, minutes: whole(values.busyMinutes) ?? 0 },
      hours: open.map(({ weekday }) => ({ weekday, opens: values[`opens-${weekday}`], closes: values[`closes-${weekday}`] })),
    },
  });
  if (!result.ok) {
    const state = failed(result, values, prev);
    // The API says hours.2.closes (third open day); the form calls it closes-<weekday>.
    for (const { path, message } of result.details) {
      const busy = { "busy.orders": "busyOrders", "busy.minutes": "busyMinutes" }[path];
      if (busy && state.fieldErrors) state.fieldErrors[busy] ??= message;
      const [, index, field] = /^hours\.(\d+)\.(opens|closes)$/.exec(path) ?? [];
      const day = open[Number(index)];
      if (field && day && state.fieldErrors) state.fieldErrors[`${field}-${day.weekday}`] ??= message;
    }
    return state;
  }
  refresh();
  return { status: "saved", message: "Opening hours saved.", attempt: prev.attempt + 1 };
}

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text);
const specialDayPath = (locationId: string, date: string) =>
  `/v1/locations/${encodeURIComponent(locationId)}/special-days/${encodeURIComponent(date)}`;

/** Closes a kitchen or changes its hours on one date. */
export async function saveSpecialDayAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, ["date", "closed", "opens", "closes"]);
  if (!isDate(values.date)) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: { date: "Choose a date." }, values, attempt: prev.attempt + 1 };
  }
  const hours = values.closed === "on" ? null : { opens: values.opens, closes: values.closes };
  const result = await apiRequest<SpecialDay[]>(specialDayPath(locationId, values.date), { method: "PUT", token, body: { hours } });
  if (!result.ok) {
    // The API says hours.closes; the form calls it closes.
    const details = result.details.map((d) => ({ ...d, path: d.path.replace(/^hours\./, "") }));
    return failed({ ...result, details }, values, prev);
  }
  refresh();
  return { status: "saved", message: `${calendarDay(values.date)} saved.`, attempt: prev.attempt + 1 };
}

/** Back to the weekday's normal hours. The button pressed says which date. */
export async function removeSpecialDayAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const { date } = textValues(formData, ["date"]);
  if (!isDate(date)) return { status: "error", message: "Choose a date to remove.", attempt: prev.attempt + 1 };
  const result = await apiRequest<SpecialDay[]>(specialDayPath(locationId, date), { method: "DELETE", token });
  // Already gone (removed in another tab): that is what was asked for.
  if (!result.ok && result.code !== "not_found") return failed(result, {}, prev);
  refresh();
  return { status: "saved", message: `${calendarDay(date)} is back to normal hours.`, attempt: prev.attempt + 1 };
}
