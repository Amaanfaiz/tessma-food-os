import { formatPence } from "@/lib/money";

/** The two lines above a total that a discount code made lower. */
export function DiscountLines({ subtotalPence, code, amountPence }: { subtotalPence: number; code: string; amountPence: number }) {
  return (
    <>
      <p className="flex justify-between gap-3 text-ink">
        Subtotal <span className="tabular-nums">{formatPence(subtotalPence)}</span>
      </p>
      <p className="flex justify-between gap-3 font-semibold text-success-700">
        <span className="min-w-0 break-words">Discount ({code})</span>
        <span className="tabular-nums">−{formatPence(amountPence)}</span>
      </p>
    </>
  );
}
