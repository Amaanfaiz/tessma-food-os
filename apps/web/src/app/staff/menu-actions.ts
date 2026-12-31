"use server";

import { refresh, updateTag } from "next/cache";
import { STOREFRONT_TAG } from "@/lib/storefront-tag";
import { redirect } from "next/navigation";
import { apiRequest, type ModifierGroup, type Product } from "@/lib/api";
import { textValues, type FormState } from "@/lib/forms";
import { parsePounds } from "@/lib/money";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

/**
 * Menu changes. Each action checks the session; the API checks the admin role, the tenant and
 * that every reference belongs to the same brand. Prices are typed in pounds and sent as pence.
 */

const enc = encodeURIComponent;
const checked = (formData: FormData, name: string) => formData.get(name) === "on";

/** A price field as pence, or a field error. */
function priceField(values: Record<string, string>, name: string, label: string, errors: Record<string, string>): number | undefined {
  const pence = parsePounds(values[name] ?? "");
  if (pence === null) errors[name] = `Enter ${label} in pounds and pence, like 8.95.`;
  return pence ?? undefined;
}

function invalid(prev: FormState, values: Record<string, string>, fieldErrors: Record<string, string>): FormState {
  return { status: "error", message: "Check the highlighted fields.", fieldErrors, values, attempt: prev.attempt + 1 };
}

export async function createCategoryAction(brandId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, ["name"]);
  const result = await apiRequest(`/v1/brands/${enc(brandId)}/categories`, { method: "POST", token, body: values });
  if (!result.ok) return failedState(result, values, prev);
  updateTag(STOREFRONT_TAG);
  refresh();
  return { status: "saved", message: `Category “${values.name}” added.`, attempt: prev.attempt + 1 };
}

const PRODUCT_FIELDS = ["categoryId", "name", "description", "price", "taxRateId", "picture", "photo", "originalAllergens"] as const;

/** Creates (productId null) or updates a product. Allergen changes must be confirmed (rule 7). */
export async function saveProductAction(
  brandId: string,
  productId: string | null,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, PRODUCT_FIELDS);
  const allergens = formData.getAll("allergens").map(String).sort();
  const confirmed = checked(formData, "allergensConfirmed");
  const keep = {
    ...values,
    allergens: allergens.join(","),
    allergensConfirmed: confirmed ? "on" : "",
    diets: formData.getAll("diets").map(String).join(","),
    spice: formData.getAll("spice").map(String).join(","),
    isAvailable: checked(formData, "isAvailable") ? "on" : "",
    modifierGroupIds: formData.getAll("modifierGroupIds").map(String).join(","),
  };

  const errors: Record<string, string> = {};
  const pricePence = priceField(values, "price", "the price", errors);
  const allergensChanged = productId === null || allergens.join(",") !== values.originalAllergens;
  if (allergensChanged && !confirmed) {
    errors.allergensConfirmed = "Confirm you have checked the allergens against the recipe.";
  }
  if (Object.keys(errors).length > 0) return invalid(prev, keep, errors);

  const body = {
    categoryId: values.categoryId,
    name: values.name,
    description: values.description,
    pricePence,
    taxRateId: values.taxRateId,
    picture: values.picture || null,
    photo: values.photo || null,
    diets: formData.getAll("diets").map(String),
    spice: formData.getAll("spice").map(String),
    isAvailable: checked(formData, "isAvailable"),
    modifierGroupIds: formData.getAll("modifierGroupIds").map(String),
    ...(allergensChanged ? { allergens, allergensConfirmed: true } : {}),
  };
  const result = productId
    ? await apiRequest<Product>(`/v1/products/${enc(productId)}`, { method: "PATCH", token, body })
    : await apiRequest<Product>(`/v1/brands/${enc(brandId)}/products`, { method: "POST", token, body });
  if (!result.ok) {
    const state = failedState(result, keep, prev);
    // The API names the field pricePence; the form calls it price.
    if (state.fieldErrors?.pricePence) state.fieldErrors.price = state.fieldErrors.pricePence;
    return state;
  }
  updateTag(STOREFRONT_TAG);
  redirect(`/staff/brands/${enc(brandId)}/menu`);
}

/** The quick on/off switch on the menu page (AC-05: unavailable products can't be ordered). */
export async function setProductAvailabilityAction(productId: string, isAvailable: boolean): Promise<void> {
  const token = await tokenOrSignIn();
  const result = await apiRequest(`/v1/products/${enc(productId)}`, { method: "PATCH", token, body: { isAvailable } });
  if (!result.ok) failedState(result, {}, { status: "idle", attempt: 0 });
  updateTag(STOREFRONT_TAG);
  refresh();
}

const GROUP_FIELDS = ["name", "minSelect", "maxSelect"] as const;

/** Creates (groupId null) or updates an option group's name and choice limits. */
export async function saveModifierGroupAction(
  brandId: string,
  groupId: string | null,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = textValues(formData, GROUP_FIELDS);
  const errors: Record<string, string> = {};
  const whole = (name: "minSelect" | "maxSelect") => {
    if (!/^\d{1,2}$/.test(values[name])) errors[name] = "Enter a whole number from 0 to 20.";
    return Number(values[name]);
  };
  const body = { name: values.name, minSelect: whole("minSelect"), maxSelect: whole("maxSelect") };
  if (Object.keys(errors).length > 0) return invalid(prev, values, errors);

  const result = groupId
    ? await apiRequest<ModifierGroup>(`/v1/modifier-groups/${enc(groupId)}`, { method: "PATCH", token, body })
    : await apiRequest<ModifierGroup>(`/v1/brands/${enc(brandId)}/modifier-groups`, { method: "POST", token, body });
  if (!result.ok) return failedState(result, values, prev);
  updateTag(STOREFRONT_TAG);
  if (!groupId) redirect(`/staff/brands/${enc(brandId)}/menu/option-groups/${result.data.id}`);
  refresh();
  return { status: "saved", message: "Option group saved.", attempt: prev.attempt + 1 };
}

/** Adds an option (modifier) to a group, or updates one (modifierId given). */
export async function saveModifierAction(
  groupId: string,
  modifierId: string | null,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = await tokenOrSignIn();
  const allergens = formData.getAll("allergens").map(String).sort();
  const confirmed = checked(formData, "allergensConfirmed");
  const values: Record<string, string> = { ...textValues(formData, ["name", "priceDelta", "originalAllergens"]), allergens: allergens.join(","), allergensConfirmed: confirmed ? "on" : "" };
  const errors: Record<string, string> = {};
  const priceDeltaPence = priceField({ priceDelta: values.priceDelta || "0" }, "priceDelta", "the extra cost", errors);
  // Same rule as for a dish: a changed list must have been checked.
  const allergensChanged = values.allergens !== values.originalAllergens;
  if (allergensChanged && !confirmed) errors.allergensConfirmed = "Confirm you have checked the allergens against the recipe.";
  const allergenFields = allergensChanged ? { allergens, allergensConfirmed: true } : {};
  if (Object.keys(errors).length > 0) return invalid(prev, values, errors);

  const result = modifierId
    ? await apiRequest(`/v1/modifiers/${enc(modifierId)}`, {
        method: "PATCH",
        token,
        body: { name: values.name, priceDeltaPence, ...allergenFields, isAvailable: checked(formData, "isAvailable") },
      })
    : await apiRequest(`/v1/modifier-groups/${enc(groupId)}/modifiers`, { method: "POST", token, body: { name: values.name, priceDeltaPence, ...allergenFields } });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    if (state.fieldErrors?.priceDeltaPence) state.fieldErrors.priceDelta = state.fieldErrors.priceDeltaPence;
    return state;
  }
  updateTag(STOREFRONT_TAG);
  refresh();
  return { status: "saved", message: modifierId ? "Option saved." : `Option “${values.name}” added.`, attempt: prev.attempt + 1 };
}
