"use server";

import { redirect } from "next/navigation";
import { apiRequest, type IssuedPassword, type StaffAccount } from "@/lib/api";
import { textValues, type FormState } from "@/lib/forms";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

/** `issued`: a temporary password to pass on. It is only ever in this one answer. */
export type IssuedState = FormState & { issued?: { name: string; email: string; temporaryPassword: string } };

const accountValues = (formData: FormData) => ({
  ...textValues(formData, ["name", "email", "role", "isActive", "brandId"]),
  locationIds: formData.getAll("locationIds").map(String).join(","),
}) as Record<"name" | "email" | "role" | "isActive" | "brandId" | "locationIds", string>;
const ids = (text: string) => text.split(",").filter(Boolean);
/** What the role gives access to. Admins have every kitchen; only a brand manager has a brand. */
const access = ({ role, locationIds, brandId }: ReturnType<typeof accountValues>) => ({
  role,
  locationIds: role === "admin" ? [] : ids(locationIds),
  brandId: role === "brand_manager" ? brandId || null : null,
});

export async function createStaffAction(prev: IssuedState, formData: FormData): Promise<IssuedState> {
  const token = await tokenOrSignIn();
  const values = accountValues(formData);
  const { name, email } = values;
  const result = await apiRequest<IssuedPassword>("/v1/staff", {
    method: "POST",
    token,
    body: { name, email, ...access(values) },
  });
  if (!result.ok) return conflictOn("email", failedState(result, values, prev));
  return issued(result.data, "Account created.", prev);
}

export async function updateStaffAction(staffId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = accountValues(formData);
  const result = await apiRequest<StaffAccount>(`/v1/staff/${encodeURIComponent(staffId)}`, {
    method: "PUT",
    token,
    body: { name: values.name, isActive: values.isActive === "on", ...access(values) },
  });
  if (!result.ok) return conflictOn(null, failedState(result, values, prev));
  redirect("/staff/team");
}

export async function resetPasswordAction(staffId: string, prev: IssuedState): Promise<IssuedState> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<IssuedPassword>(`/v1/staff/${encodeURIComponent(staffId)}/reset-password`, { method: "POST", token });
  if (!result.ok) return conflictOn(null, failedState(result, {}, prev));
  return issued(result.data, "Password reset. They have been signed out everywhere.", prev);
}

/** Your own password. Never sent back to the form, whatever happens. */
export async function changePasswordAction(prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const field = (name: string) => String(formData.get(name) ?? ""); // not trimmed: spaces count in a password
  const newPassword = field("newPassword");
  if (newPassword !== field("repeatPassword")) {
    const fieldErrors = { repeatPassword: "The two new passwords are different." };
    return { status: "error", message: "Check the highlighted fields.", fieldErrors, attempt: prev.attempt + 1 };
  }
  const result = await apiRequest("/v1/auth/change-password", { method: "POST", token, body: { currentPassword: field("currentPassword"), newPassword } });
  if (!result.ok) return conflictOn(null, failedState(result, {}, prev));
  redirect("/staff");
}

const issued = ({ staff, temporaryPassword }: IssuedPassword, message: string, prev: FormState): IssuedState => ({
  status: "saved",
  message,
  issued: { name: staff.name, email: staff.email, temporaryPassword },
  attempt: prev.attempt + 1,
});

/** The shared helper files a conflict under `slug`, which these forms don't have. */
function conflictOn(field: string | null, state: FormState): FormState {
  const { slug, ...rest } = state.fieldErrors ?? {};
  if (!slug) return state;
  return field ? { ...state, fieldErrors: { ...rest, [field]: slug } } : { ...state, message: slug, fieldErrors: rest };
}
