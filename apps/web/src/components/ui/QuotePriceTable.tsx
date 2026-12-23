import { formatPence } from "@/lib/money";
import type { QuotePrice } from "@/lib/quotes";
import { Price } from "./Price";

/** What a quote is made of. The same on the staff and the customer side. */
export function QuotePriceTable({ price }: { price: QuotePrice }) {
  const { guests, lines, perGuestPence, totalPence, vatPence, vatRateBps, depositPence, depositPercent, balancePence } = price;
  const row = "flex items-baseline justify-between gap-4";
  return (
    <div className="flex flex-col gap-3 text-ink">
      <ul className="divide-y divide-border border-b border-border">
        {lines.map((l) => (
          <li key={l.name} className={`${row} py-2`}>
            <span className="min-w-0">
              {l.name}
              {l.description && <span className="block text-sm text-ink-muted">{l.description}</span>}
              {l.kind !== "fixed" && (
                <span className="block text-sm text-ink-muted">
                  {l.quantity.toLocaleString("en-GB")} × {formatPence(l.unitPricePence)}
                </span>
              )}
            </span>
            <Price pence={l.linePence} />
          </li>
        ))}
      </ul>
      <p className={`${row} text-lg font-semibold`}>
        Total for {guests.toLocaleString("en-GB")} {guests === 1 ? "guest" : "guests"} <Price pence={totalPence} weight="bold" className="text-xl" />
      </p>
      <p className="text-sm text-ink-muted">
        {formatPence(perGuestPence)} per guest{lines.some((l) => l.kind === "fixed") && ", plus the fixed prices"}. Includes VAT of {formatPence(vatPence)} ({vatRateBps / 100}%).
      </p>
      {depositPence > 0 && (
        <div className="flex flex-col gap-1 border-t border-border pt-3">
          <p className={row}>
            Deposit ({depositPercent}%) <Price pence={depositPence} />
          </p>
          <p className={row}>
            Left to pay <Price pence={balancePence} />
          </p>
        </div>
      )}
    </div>
  );
}
