"use client";

import { useState, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/cx";
import { formatPence } from "@/lib/money";
import { axisPounds, axisTop, orderCount, type Column } from "@/lib/sales";

/**
 * Sales per day or week. One series, so one colour and no legend. Point at a column, or focus the chart
 * and use the arrow keys, for its numbers; they are all in the table below too.
 */
export function SalesChart({ columns, title }: { columns: Column[]; title: string }) {
  const [active, setActive] = useState<number | null>(null);
  const highest = Math.max(...columns.map((c) => c.salesPence));
  const top = axisTop(highest);
  const peak = columns.findIndex((c) => c.salesPence === highest);
  const last = columns.length - 1;
  const labelEvery = columns.length <= 7 ? 1 : columns.length <= 13 ? 3 : 9;

  const onKeyDown = (event: KeyboardEvent) => {
    const from = active ?? last;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, to)));
  };

  return (
    <figure className="flex flex-col">
      <div
        role="img"
        tabIndex={0}
        aria-label={`${title}. Highest: ${formatPence(highest)}, ${columns[peak].name}. Use the arrow keys to read each column.`}
        onKeyDown={onKeyDown}
        onFocus={() => setActive((i) => i ?? last)}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
        className="mb-2 flex gap-2 rounded-sm pb-3 pt-8"
      >
        <div aria-hidden="true" className="relative h-48 w-12 shrink-0 text-right text-xs tabular-nums text-ink-muted">
          {[0, 0.5, 1].map((part) => (
            <span key={part} className="absolute right-0 translate-y-1/2" style={{ bottom: `${part * 100}%` }}>
              {axisPounds(top * part, top)}
            </span>
          ))}
        </div>
        <div aria-hidden="true" className="relative h-48 flex-1">
          {[0, 0.5, 1].map((part) => (
            <div key={part} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${part * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {columns.map((c, i) => (
              <div key={c.date} onPointerEnter={() => setActive(i)} className="relative flex h-full min-w-0 flex-1 items-end justify-center px-px">
                <div
                  className={cx("w-full max-w-6 rounded-t-[4px]", active === i ? "bg-primary-700" : "bg-primary-600", active !== null && active !== i && "opacity-60")}
                  style={{ height: `${(c.salesPence / top) * 100}%` }}
                />
                {i === peak && active === null && highest > 0 && (
                  <span
                    className={cx("absolute whitespace-nowrap pb-1 text-xs font-semibold tabular-nums text-ink", labelPlace(i, columns.length))}
                    style={{ bottom: `${(c.salesPence / top) * 100}%` }}
                  >
                    {formatPence(c.salesPence)}
                  </span>
                )}
                {active === i && (
                  <div
                    className={cx("pointer-events-none absolute z-10 mb-1 whitespace-nowrap rounded-sm bg-surface px-3 py-2 text-sm text-ink shadow-raised", edge(i, columns.length))}
                    style={{ bottom: `${Math.min(70, (c.salesPence / top) * 100)}%` }}
                  >
                    <span className="block font-semibold tabular-nums">{formatPence(c.salesPence)}</span>
                    <span className="block text-ink-muted">{orderCount(c.orders)}</span>
                    <span className="block text-ink-muted">{c.name}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="ml-14 flex h-5 text-xs text-ink-muted">
        {columns.map((c, i) => (
          <span key={c.date} className="relative min-w-0 flex-1">
            {(last - i) % labelEvery === 0 && <span className={cx("absolute whitespace-nowrap", labelPlace(i, columns.length))}>{c.label}</span>}
          </span>
        ))}
      </div>
      {/* Read out while someone moves along with the arrow keys. */}
      <p role="status" className="sr-only">
        {active !== null && `${columns[active].name}: ${formatPence(columns[active].salesPence)}, ${orderCount(columns[active].orders)}`}
      </p>
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-primary-700 underline">Show as a table</summary>
        <table className="mt-2 w-full max-w-md text-left text-ink">
          <caption className="sr-only">{title}</caption>
          <thead className="border-b border-border text-sm text-ink-muted">
            <tr>
              <th scope="col" className="py-2 font-semibold">{columns.length === 13 ? "Week" : "Day"}</th>
              <th scope="col" className="py-2 text-right font-semibold">Orders</th>
              <th scope="col" className="py-2 text-right font-semibold">Sales</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((c) => (
              <tr key={c.date} className="border-b border-border last:border-0">
                <th scope="row" className="py-2 font-normal">{c.name}</th>
                <td className="py-2 text-right tabular-nums">{c.orders}</td>
                <td className="py-2 text-right tabular-nums">{formatPence(c.salesPence)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

const CENTRED = "left-1/2 -translate-x-1/2";
/** Centred over its column, except near the sides, where it would stick out of the chart. */
const edge = (i: number, count: number) => (i < count * 0.15 ? "left-0" : i >= count * 0.85 ? "right-0" : CENTRED);
/** Up to seven columns are wide enough for a short label, also at the sides. */
const labelPlace = (i: number, count: number) => (count <= 7 ? CENTRED : edge(i, count));
