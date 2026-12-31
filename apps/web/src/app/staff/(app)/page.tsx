import { Suspense } from "react";
import { AttentionList } from "@/components/staff/AttentionList";
import { AutoRefresh } from "@/components/staff/AutoRefresh";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Stat } from "@/components/ui/Stat";
import type { AttentionGroup } from "@/lib/attention";
import type { OrderPage } from "@/lib/order-types";
import { averageOrder, change, PERIODS, type SalesReport } from "@/lib/sales";
import { formatPence } from "@/lib/money";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";

export default function StaffHome() {
  return (
    <Suspense fallback={<LoadingState label="Loading overview…" />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const { me } = await requireStaff();
  const [attention, orders, sales] = await Promise.all([
    staffGet<AttentionGroup[]>("/v1/attention"),
    staffGet<OrderPage>("/v1/orders?view=open&limit=100"),
    runsKitchens(me.user.role) ? staffGet<SalesReport>("/v1/reports/sales?days=1") : null, // the API refuses it to anyone else
  ]);
  const open = unwrap(orders);
  const today = sales && unwrap(sales);
  const { before } = PERIODS[0];
  return (
    <>
      <PageHeader title={`Hello, ${me.user.name}`}>
        <ButtonLink href="/staff/kitchen">Open kitchen display</ButtonLink>
      </PageHeader>
      <AutoRefresh />
      {/* Never "nothing is waiting" when we don't know. */}
      {attention.ok || attention.status === 401 ? (
        <AttentionList groups={unwrap(attention)} />
      ) : (
        <ErrorState title="We couldn’t check what needs attention">This page tries again by itself.</ErrorState>
      )}
      <section aria-labelledby="today-heading" className="flex flex-col gap-3">
        <h2 id="today-heading" className="text-xl font-bold text-ink">
          Today
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Stat label="Open orders" href="/staff/orders" value={`${open.orders.length}${open.nextCursor ? "+" : ""}`}>
            Not handed over yet, also for later days
          </Stat>
          {today && (
            <>
              <Stat label="Sales so far" href="/staff/sales?days=1" value={formatPence(today.totals.salesPence)}>
                {change(today.totals.salesPence, today.previous.salesPence, before)}
              </Stat>
              <Stat label="Paid orders" href="/staff/sales?days=1" value={today.totals.orders.toLocaleString("en-GB")}>
                {today.totals.orders > 0 ? `${averageOrder(today.totals)} on average` : change(0, today.previous.orders, before)}
              </Stat>
            </>
          )}
        </div>
      </section>
    </>
  );
}
