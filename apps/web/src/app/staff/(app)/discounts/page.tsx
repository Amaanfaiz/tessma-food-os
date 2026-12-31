import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { DISCOUNT_STATUS, offer, perCustomer, period, whereAndWhen, type Discount } from "@/lib/discounts";
import { formatPence } from "@/lib/money";
import { orderCount } from "@/lib/sales";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function DiscountsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading discount codes…" rows={4} />}>
      <Discounts />
    </Suspense>
  );
}

async function Discounts() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see discount codes." />;
  const discounts = unwrap(await staffGet<Discount[]>("/v1/discounts"));
  return (
    <>
      <PageHeader title="Discount codes">
        <ButtonLink href="/staff/discounts/new">Add a code</ButtonLink>
      </PageHeader>
      {discounts.length === 0 ? (
        <EmptyState title="No discount codes yet">Customers type a code in their basket to pay less.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {discounts.map((d) => (
            <li key={d.id}>
              <Card className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/staff/discounts/${d.id}`} className="text-lg font-semibold text-primary-700 underline">
                    {d.code}
                  </Link>
                  <Badge tone={DISCOUNT_STATUS[d.status].tone}>{DISCOUNT_STATUS[d.status].label}</Badge>
                </div>
                <p className="text-ink">{offer(d)}</p>
                <p className="text-sm text-ink-muted">{period(d)}</p>
                {whereAndWhen(d) && <p className="text-sm text-ink-muted">{whereAndWhen(d)}</p>}
                {perCustomer(d) && <p className="text-sm text-ink-muted">{perCustomer(d)}</p>}
                <p className="text-sm text-ink-muted">
                  Used by {d.maxUses === null ? orderCount(d.timesUsed) : `${d.timesUsed.toLocaleString("en-GB")} of at most ${orderCount(d.maxUses)}`},{" "}
                  {formatPence(d.givenPence)} given in total
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
