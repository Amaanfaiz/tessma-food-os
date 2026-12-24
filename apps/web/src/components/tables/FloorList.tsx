import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { cx } from "@/components/ui/cx";
import { formatPence } from "@/lib/money";
import { sittingFor, type Floor } from "@/lib/tables";

/** Every table at a glance: free or not, how long, how much, and where food is waiting to be brought. */
export function FloorList({ floor: { location, now, tables } }: { floor: Floor }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {tables.map(({ id, label, seats, bill }) => (
        <li key={id}>
          <Link
            href={`/staff/tables/${location.id}/${id}`}
            className={cx("flex h-full min-h-32 flex-col gap-1 rounded-lg border p-4 text-ink shadow-card", bill ? "border-primary-600 bg-primary-50 hover:bg-surface" : "border-border-strong bg-surface hover:bg-canvas")}
          >
            <span className="break-words text-xl font-bold">Table {label}</span>
            {bill ? (
              <>
                <span>In use · {sittingFor(bill.openedAt, now)}</span>
                <span className="text-lg font-semibold tabular-nums">{formatPence(bill.totalPence)}</span>
                <span className="mt-auto flex flex-wrap gap-1 pt-1">
                  {bill.ready > 0 && <Badge tone="success">Ready to serve</Badge>}
                  {bill.cooking > 0 && <Badge tone="warning">In the kitchen</Badge>}
                </span>
              </>
            ) : (
              <span>
                Free · {seats} {seats === 1 ? "seat" : "seats"}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
