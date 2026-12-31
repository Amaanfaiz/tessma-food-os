import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { apiRequest, type ApiResult } from "./api";
import { CUSTOMER_SIGN_IN_PATH, type Customer, type CustomerSession, type OfferWording } from "./customer";
import type { Perks } from "./loyalty";
import { TENANT } from "./storefront";

/** A customer's session (ADR 0015): its own cookie, kept the same way as the staff one, and worth nothing on staff pages. */
const COOKIE = "tessma_customer_session";

export const accountPath = (rest = "") => `/v1/storefront/${TENANT()}/account${rest}`;

export async function getCustomerToken(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

/** Server actions only. */
export async function setCustomerCookie({ token, expiresAt }: CustomerSession): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

/** Server actions only. The orders placed in this browser go too: the next person at it must not cancel them (ADR 0041). */
export async function clearCustomerCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
  for (const { name } of jar.getAll()) if (name.startsWith("tessma_order_")) jar.delete(name);
}

/** The signed-in customer, or null for a guest. Asked once per request. */
export const getCustomer = cache(async (): Promise<Customer | null> => {
  const token = await getCustomerToken();
  if (!token) return null;
  const result = await apiRequest<Customer>(accountPath(), { token });
  if (result.ok) return result.data;
  if (result.status === 401) return null;
  throw new Error(result.message);
});

export async function requireCustomer(): Promise<Customer> {
  return (await getCustomer()) ?? redirect(CUSTOMER_SIGN_IN_PATH);
}

/** null = not available just now. The page still works, without the boxes. */
export async function getOfferWording(): Promise<OfferWording | null> {
  const result = await apiRequest<OfferWording>(accountPath("/offer-wording"));
  return result.ok ? result.data : null;
}

/** null = no rewards, or not available just now: then the page doesn't mention them. */
export async function getPerks(): Promise<Perks | null> {
  const result = await apiRequest<Perks | null>(`/v1/storefront/${TENANT()}/perks`);
  return result.ok ? result.data : null;
}

export async function customerGet<T>(rest: string): Promise<ApiResult<T>> {
  return apiRequest<T>(accountPath(rest), { token: await getCustomerToken() });
}
