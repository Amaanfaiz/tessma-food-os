"use client";

import Link from "next/link";
import { estimateTotal, itemCount } from "@/lib/basket";
import { useBasket } from "@/lib/basket-store";
import { formatPence } from "@/lib/money";

/** Sticky "View basket" link while the basket has something in it. */
export function BasketBar({ locationSlug }: { locationSlug: string }) {
  const [items] = useBasket(locationSlug);
  const count = itemCount(items);
  if (count === 0) return null;
  return (
    <div className="sticky bottom-0 z-10 -mx-4 border-t border-border bg-canvas/95 px-4 py-3 backdrop-blur">
      <Link
        href={`/order/${locationSlug}/basket`}
        className="mx-auto flex min-h-12 max-w-xl items-center justify-between gap-3 rounded-control bg-highlight px-5 font-semibold text-on-highlight shadow-raised hover:underline"
      >
        <span>
          View basket · {count} {count === 1 ? "item" : "items"}
        </span>
        <span className="tabular-nums">{formatPence(estimateTotal(items))}</span>
      </Link>
    </div>
  );
}
