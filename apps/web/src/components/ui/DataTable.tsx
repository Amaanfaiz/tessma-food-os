import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "./cx";

/** `right`: numbers, so their digits line up. */
type Column = { label: string; right?: boolean };

/** A list as a table on its own card. On a small screen it scrolls sideways by itself, not the whole page. */
export function DataTable({ caption, columns, children }: { caption: string; columns: Column[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-card">
      <table className="w-full text-left text-ink">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border text-sm text-ink-muted">
          <tr>
            {columns.map(({ label, right }) => (
              <th key={label} scope="col" className={cx("px-4 py-3 font-semibold whitespace-nowrap", right && "text-right")}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** One line of the table. It starts with a link to the record; `below` is a second line under it. */
export function DataRow({ href, title, below, children }: { href: string; title: string; below?: string; children: ReactNode }) {
  return (
    <tr className="border-b border-border align-top last:border-0 hover:bg-canvas">
      <th scope="row" className="px-4 py-2 font-normal">
        <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
          {title}
        </Link>
        {below && <span className="-mt-2 block pb-2 text-sm text-ink-muted">{below}</span>}
      </th>
      {children}
    </tr>
  );
}

export function Cell({ right = false, nowrap = false, children }: { right?: boolean; nowrap?: boolean; children: ReactNode }) {
  return <td className={cx("px-4 py-4", right && "text-right tabular-nums", nowrap && "whitespace-nowrap")}>{children}</td>;
}
