import type { Arrival, OrderStatus } from "./storefront-types";

/** A customer's own account, as the API returns it (no server-only code: the forms use these too). */
export type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  birthday: { day: number; month: number } | null;
  /** May we send offers this way? */
  offers: { email: boolean; sms: boolean };
};
/** The text next to the boxes for offers. It comes from the API, which keeps the words someone agreed to (ADR 0023). */
export type OfferWording = { version: string; email: string; sms: string };
export type CustomerSession = { token: string; expiresAt: string; customer: Customer };
export type CustomerOrders = {
  orders: {
    id: string;
    reference: string;
    status: OrderStatus;
    collectionAt: string;
    /** null = collected. */
    delivery: Arrival | null;
    location: { slug: string; name: string; timeZone: string };
    lines: { name: string; quantity: number }[];
    totalPence: number;
    /** Theirs once they have the order. */
    pointsEarned: number;
    pointsUsed: number;
  }[];
  nextCursor: string | null;
};

export const ACCOUNT_PATH = "/account";
export const CUSTOMER_SIGN_IN_PATH = "/account/sign-in";
export const CUSTOMER_SIGN_UP_PATH = "/account/sign-up";

/**
 * Where to go after signing in. It comes from the address bar, so only our own basket and checkout are accepted:
 * anything else (another site, for one) goes to the account.
 */
export const afterSignIn = (next: unknown): string =>
  typeof next === "string" && /^\/order\/[a-z0-9-]{1,60}\/(basket|checkout)$/.test(next) ? next : ACCOUNT_PATH;

/** Without an account: on to the page they came from, or to the kitchens. */
export const guestPath = (next: string) => (next === ACCOUNT_PATH ? "/order" : next);

/** Keeps the destination when switching between signing in and signing up. */
export const withNext = (path: string, next: string) => (next === ACCOUNT_PATH ? path : `${path}?next=${encodeURIComponent(next)}`);
