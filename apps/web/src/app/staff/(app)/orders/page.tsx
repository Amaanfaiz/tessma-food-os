import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { cx } from "@/components/ui/cx";
import { Price } from "@/components/ui/Price";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { arrivalTime, slotDay, slotTime } from "@/lib/collection-text";
import { originText, statusLabel, type OrderPage } from "@/lib/order-types";
import { staffGet, unwrap } from "@/lib/session";

const VIEWS = [
  { key: "open", label: "Open", empty: "No open orders" },
  { key: "closed", label: "Finished and cancelled", empty: "No finished orders yet" },
  { key: "unpaid", label: "Payment not finished", empty: "No unfinished payments" },
] as const;

type Props = PageProps<"/staff/orders">;

export default function OrdersPage(props: Props) {
  return (
    <>
      <PageHeader title="Orders" />
      <Suspense fallback={<LoadingState label="Loading orders…" rows={4} />}>
        <Orders {...props} />
      </Suspense>
    </>
  );
}

async function Orders({ searchParams }: Props) {
  const query = await searchParams;
  const view = VIEWS.find((v) => v.key === query.view) ?? VIEWS[0];
  const cursor = typeof query.cursor === "string" ? `&cursor=${encodeURIComponent(query.cursor)}` : "";
  const { orders, nextCursor } = unwrap(await staffGet<OrderPage>(`/v1/orders?view=${view.key}${cursor}`));
  return (
    <>
      <nav aria-label="Order lists">
        <ul className="flex flex-wrap gap-2">
          {VIEWS.map((v) => (
            <li key={v.key}>
              <Link
                href={`/staff/orders?view=${v.key}`}
                aria-current={v.key === view.key ? "page" : undefined}
                className={cx(
                  "inline-flex min-h-11 items-center rounded-md border px-4 font-semibold",
                  v.key === view.key ? "border-primary-600 bg-primary-50 text-primary-700" : "border-border-strong bg-surface text-ink hover:bg-canvas",
                )}
              >
                {v.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {orders.length === 0 ? (
        <EmptyState title={view.empty} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-ink">
            <caption className="sr-only">{view.label} orders</caption>
            <thead className="border-b border-border text-sm text-ink-muted">
              <tr>
                {["Order", "Status", "Collect or deliver", "Customer", "Brands", "Total"].map((h) => (
                  <th key={h} scope="col" className={cx("px-4 py-3 font-semibold", h === "Total" && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-border align-top last:border-0">
                  <th scope="row" className="px-4 py-2 font-semibold">
                    <Link href={`/staff/orders/${o.id}`} className="inline-flex min-h-11 items-center text-primary-700 underline">
                      {o.reference}
                    </Link>
                  </th>
                  <td className="px-4 py-4">
                    <Badge tone={statusLabel(o.status, o.delivery !== null).tone}>{statusLabel(o.status, o.delivery !== null).label}</Badge>
                  </td>
                  <td className="px-4 py-4">
                    <span className="font-semibold whitespace-nowrap">{o.delivery ? `Delivery ${arrivalTime(o.delivery, o.timeZone)}` : slotTime(o.collectionAt, o.timeZone)}</span>
                    <span className="block text-sm text-ink-muted">{slotDay(o.delivery?.from ?? o.collectionAt, o.timeZone)}</span>
                    <span className="block text-sm text-ink-muted">{o.locationName}</span>
                  </td>
                  <td className="px-4 py-4">
                    {[o.customerName, originText(o)].filter(Boolean).join(" · ")}
                    {o.unpaid && o.status !== "cancelled" && <span className="block text-sm font-semibold text-ink">To pay</span>}
                  </td>
                  <td className="px-4 py-4">
                    {o.brandNames.join(", ")}
                    <span className="block text-sm text-ink-muted">
                      {o.itemCount} {o.itemCount === 1 ? "item" : "items"}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <Price pence={o.totalPence} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nextCursor && (
        <Link href={`/staff/orders?view=${view.key}&cursor=${nextCursor}`} className="inline-flex min-h-11 items-center self-start font-semibold text-primary-700 underline">
          More orders
        </Link>
      )}
    </>
  );
}
