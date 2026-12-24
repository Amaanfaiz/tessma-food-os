import { Suspense } from "react";
import { MoreLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Cell, DataRow, DataTable } from "@/components/ui/DataTable";
import { Price } from "@/components/ui/Price";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/Tabs";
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
      <Tabs label="Order lists" tabs={VIEWS.map((v) => ({ href: `/staff/orders?view=${v.key}`, label: v.label, current: v.key === view.key }))} />
      {orders.length === 0 ? (
        <EmptyState title={view.empty} />
      ) : (
        <DataTable
          caption={`${view.label} orders`}
          columns={[{ label: "Order" }, { label: "Status" }, { label: "Collect or deliver" }, { label: "Customer" }, { label: "Brands" }, { label: "Total", right: true }]}
        >
          {orders.map((o) => (
            <DataRow key={o.id} href={`/staff/orders/${o.id}`} title={o.reference}>
              <Cell>
                <Badge tone={statusLabel(o.status, o.delivery !== null).tone}>{statusLabel(o.status, o.delivery !== null).label}</Badge>
              </Cell>
              <Cell>
                <span className="font-semibold whitespace-nowrap">{o.delivery ? `Delivery ${arrivalTime(o.delivery, o.timeZone)}` : slotTime(o.collectionAt, o.timeZone)}</span>
                <span className="block text-sm text-ink-muted">{slotDay(o.delivery?.from ?? o.collectionAt, o.timeZone)}</span>
                <span className="block text-sm text-ink-muted">{o.locationName}</span>
              </Cell>
              <Cell>
                {[o.customerName, originText(o)].filter(Boolean).join(" · ")}
                {o.unpaid && o.status !== "cancelled" && <span className="block text-sm font-semibold text-ink">To pay</span>}
              </Cell>
              <Cell>
                {o.brandNames.join(", ")}
                <span className="block text-sm text-ink-muted">
                  {o.itemCount} {o.itemCount === 1 ? "item" : "items"}
                </span>
              </Cell>
              <Cell right>
                <Price pence={o.totalPence} />
              </Cell>
            </DataRow>
          ))}
        </DataTable>
      )}
      {nextCursor && (
        <MoreLink href={`/staff/orders?view=${view.key}&cursor=${nextCursor}`}>
          More orders
        </MoreLink>
      )}
    </>
  );
}
