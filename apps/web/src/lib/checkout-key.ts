/**
 * The idempotency key of the checkout in progress, one per kitchen. It is kept (across reloads)
 * until we know how the checkout ended, so pressing the button again after a lost connection can't
 * create a second order or charge (AC-04). It is a random id, not personal data.
 */
const storageKey = (locationSlug: string) => `tessma.checkout.v1.${locationSlug}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Used when the browser blocks storage: still safe until the page is reloaded. */
const memory = new Map<string, string>();

export function checkoutKey(locationSlug: string): string {
  let stored = memory.get(locationSlug) ?? null;
  try {
    stored = window.localStorage.getItem(storageKey(locationSlug)) ?? stored;
  } catch {
    // storage blocked
  }
  if (stored && UUID.test(stored)) return stored;
  const created = crypto.randomUUID();
  memory.set(locationSlug, created);
  try {
    window.localStorage.setItem(storageKey(locationSlug), created);
  } catch {
    // storage blocked
  }
  return created;
}

export function forgetCheckoutKey(locationSlug: string): void {
  memory.delete(locationSlug);
  try {
    window.localStorage.removeItem(storageKey(locationSlug));
  } catch {
    // storage blocked
  }
}

/**
 * After these answers the next attempt is a new checkout. `conflict` is the exception to "we know how
 * it ended": the customer changed the order while the first attempt was unresolved. The new key lets
 * them carry on; a real payment provider must settle the first attempt before that (ADR 0005, limits).
 */
const SETTLED = new Set(["payment_failed", "basket_changed", "slot_unavailable", "orders_off", "delivery_unavailable", "already_ordered", "conflict"]);
export const isSettled = (code: string) => SETTLED.has(code);
