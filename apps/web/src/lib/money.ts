const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

/** 895 → "£8.95". Money is always integer pence; this is the only place it becomes pounds. */
export function formatPence(pence: number): string {
  if (!Number.isInteger(pence)) throw new Error(`Money must be whole pence, got ${pence}`);
  return gbp.format(pence / 100);
}

/** Price difference for an option: 150 → "+£1.50", 0 → "", -50 → "−£0.50". */
export function formatPriceDelta(pence: number): string {
  if (pence === 0) return "";
  return `${pence > 0 ? "+" : "−"}${formatPence(Math.abs(pence))}`;
}
