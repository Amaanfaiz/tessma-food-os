import { formatPence } from "@/lib/money";

type Props = { subtotalPence: number; taken: { label: string; amountPence: number }[]; /** null = collected. */ deliveryPence?: number | null };

/** The lines between the dishes and the total: what a code, an offer or points took off, and the delivery fee. None = nothing shown. */
export function DiscountLines({ subtotalPence, taken, deliveryPence = null }: Props) {
  if (taken.length === 0 && deliveryPence === null) return null;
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
      {deliveryPence !== null && (
        <p className="flex justify-between gap-3 text-ink">
          Delivery <span className="tabular-nums">{deliveryPence === 0 ? "Free" : formatPence(deliveryPence)}</span>
        </p>
      )}
    </>
  );
}
