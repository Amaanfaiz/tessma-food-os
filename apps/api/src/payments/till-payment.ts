/**
 * Money taken by staff (ADR 0022): no payment company is involved, so staff also give it back. Kept in
 * `payments.provider`; anything else there is an online payment.
 */
export const TILL_METHODS = ['cash', 'card'] as const;
export type TillMethod = (typeof TILL_METHODS)[number];

/** A phone order that is paid when it is collected. */
export const NOT_PAID_YET = 'till';
export const tillProvider = (method: TillMethod) => `till_${method}`;

export type PaymentMethod = 'online' | TillMethod;
/** null = not paid yet, so nobody knows. */
export function paymentMethod(provider: string): PaymentMethod | null {
  if (provider === NOT_PAID_YET) return null;
  return TILL_METHODS.find((m) => provider === tillProvider(m)) ?? 'online';
}
