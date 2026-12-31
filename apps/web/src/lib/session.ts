import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { apiRequest, type ApiResult, type Me } from "./api";

/**
 * The staff session lives in an HttpOnly cookie that only the Next.js server reads; it is sent
 * to the API as a Bearer token. See docs/decisions/0003-staff-sign-in.md.
 */
export const SESSION_COOKIE = "tessma_staff_session";
export const SIGN_IN_PATH = "/staff/sign-in";
export const PASSWORD_PATH = "/staff/password";
export const DRIVER_PATH = "/staff/deliveries";
const BRAND_PATH = "/staff/dishes";

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** Server actions only. */
export async function setSessionCookie(token: string, expiresAt: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

/** Server actions only. */
export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * The signed-in member of staff, checked with the API once per request. Sends anyone without a
 * live session to the sign-in page. Other failures (API down) throw to the error boundary.
 * Only the password page uses it directly; every other page uses one of the functions below.
 */
export const requireSignedIn = cache(async (): Promise<{ me: Me; token: string }> => {
  const token = await getSessionToken();
  if (!token) redirect(SIGN_IN_PATH);
  const me = await apiRequest<Me>("/v1/auth/me", { token });
  return { me: unwrap(me), token };
});

/** As above, and anyone with a temporary password first chooses their own (the API insists too). Any role. */
export async function requireAnyRole(): Promise<{ me: Me; token: string }> {
  const session = await requireSignedIn();
  if (session.me.user.mustChangePassword) redirect(PASSWORD_PATH);
  return session;
}

/** For the few pages a brand manager has too (ADR 0045). */
type Who = { brandManagers?: boolean };

/** Admins, managers and kitchen staff. Drivers and brand managers are sent to their own pages (the API refuses them the rest). */
export async function requireStaff({ brandManagers = false }: Who = {}): Promise<{ me: Me; token: string }> {
  const session = await requireAnyRole();
  if (session.me.user.role === "driver") redirect(DRIVER_PATH);
  if (session.me.user.role === "brand_manager" && !brandManagers) redirect(BRAND_PATH);
  return session;
}

/** The data, or: 401 → sign-in page, 404 → not-found page, anything else → error boundary. */
export function unwrap<T>(result: ApiResult<T>): T {
  if (result.ok) return result.data;
  if (result.status === 401) redirect(SIGN_IN_PATH);
  throw new Error(result.message);
}

/** GET with the signed-in user's token. Not for the driver page. */
export async function staffGet<T>(path: string, who?: Who): Promise<ApiResult<T>> {
  const { token } = await requireStaff(who);
  return apiRequest<T>(path, { token });
}
