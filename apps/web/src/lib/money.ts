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

/** For form fields: 895 → "8.95" (no £ sign). */
export function penceToInput(pence: number): string {
  if (!Number.isInteger(pence)) throw new Error(`Money must be whole pence, got ${pence}`);
  return (pence / 100).toFixed(2);
}

/**
 * Reads what a person typed as a price into whole pence, without floating-point maths:
 * "8.95", "£8.95", "8.9", "8", " 12.50 " → 895, 895, 890, 800, 1250. Returns null for anything
 * else (negative numbers, more than 2 decimals, letters, empty).
 */
export function parsePounds(input: string): number | null {
  const match = /^£?\s*(\d{1,6})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const pounds = Number(match[1]);
  const pence = Number((match[2] ?? "0").padEnd(2, "0"));
  return pounds * 100 + pence;
}
