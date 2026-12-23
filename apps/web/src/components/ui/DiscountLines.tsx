import { formatPence } from "@/lib/money";

/** The lines above a total that something made lower: a code, a loyalty offer, points. Nothing taken off = nothing shown. */
export function DiscountLines({ subtotalPence, taken }: { subtotalPence: number; taken: { label: string; amountPence: number }[] }) {
  if (taken.length === 0) return null;
  return (
    <>
      <p className="flex justify-between gap-3 text-ink">
        Subtotal <span className="tabular-nums">{formatPence(subtotalPence)}</span>
      </p>
      {taken.map(({ label, amountPence }) => (
        <p key={label} className="flex justify-between gap-3 font-semibold text-success-700">
          <span className="min-w-0 break-words">{label}</span>
          <span className="tabular-nums">−{formatPence(amountPence)}</span>
        </p>
      ))}
    </>
  );
}
