import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { StopOffers } from "@/components/staff/StopOffers";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { consentText, dateText, dateTimeText, type CustomerDetail } from "@/lib/customer-list";
import { pointsText } from "@/lib/loyalty";
import { formatPence } from "@/lib/money";
import { statusLabel } from "@/lib/order-types";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function CustomerDetailPage({ params }: PageProps<"/staff/customers/[customerId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading customer…" rows={4} />}>
      <CustomerView params={params} />
    </Suspense>
  );
}

const LINK = "font-semibold text-primary-700 underline";

async function CustomerView({ params }: { params: Promise<{ customerId: string }> }) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see customers." />;
  const { customerId } = await params;
  const [result, locations] = await Promise.all([
    staffGet<CustomerDetail>(`/v1/customers/${encodeURIComponent(customerId)}`),
    staffGet<Location[]>("/v1/locations"),
  ]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const customer = unwrap(result);
  const timeZone = unwrap(locations)[0]?.timeZone ?? "Europe/London";
  const facts: [string, ReactNode][] = [
    ["Email", <a key="mail" href={`mailto:${customer.email}`} className={LINK}>{customer.email}</a>],
    ["Phone", customer.phone ? <a key="tel" href={`tel:${customer.phone}`} className={LINK}>{customer.phone}</a> : "Not given"],
    ["Customer since", dateText(customer.joinedAt, timeZone)],
    ["Orders", customer.orders.toLocaleString("en-GB")],
    ["Spent in total", formatPence(customer.spentPence)],
    ["Last order", customer.lastOrderAt ? dateText(customer.lastOrderAt, timeZone) : "Never"],
    ["Favourite brand", customer.favouriteBrand ?? "None yet"],
  ];
  if (customer.points !== null) facts.push(["Loyalty", pointsText(customer.points)]);
  return (
    <>
      <PageHeader title={customer.name} back={{ href: "/staff/customers", label: "Customers" }} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">About</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-ink">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="min-w-0 break-words font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-ink-muted">Cancelled orders don’t count. Orders made without signing in aren’t here.</p>
        </Card>
        <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-bold text-ink">Offers</h2>
          <StopOffers customerId={customer.id} channel="email" allowed={customer.offers.email} />
          <StopOffers customerId={customer.id} channel="sms" allowed={customer.offers.sms} note={customer.phone ? undefined : "They haven’t given a phone number, so they can’t get texts."} />
          <h3 className="text-lg font-semibold text-ink">What they agreed to</h3>
          {customer.consents.length === 0 ? (
            <p className="text-ink-muted">They never said yes to offers.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-border text-ink">
              {customer.consents.map((c, i) => (
                <li key={i} className="py-2">
                  <p className="font-medium">{consentText(c)}</p>
                  <p className="text-sm text-ink-muted">
                    {dateTimeText(c.at, timeZone)}
                    {c.granted && ` · “${c.wording}”`}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card className="flex flex-col gap-3 lg:col-span-2">
          <h2 className="text-xl font-bold text-ink">Latest orders</h2>
          {customer.recentOrders.length === 0 ? (
            <p className="text-ink-muted">No orders yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border text-ink">
              {customer.recentOrders.map((o) => {
                const status = statusLabel(o.status, o.isDelivery);
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                    <Link href={`/staff/orders/${o.id}`} className={`inline-flex min-h-11 items-center ${LINK}`}>
                      {o.reference}
                    </Link>
                    <Badge tone={status.tone}>{status.label}</Badge>
                    <span className="min-w-0 flex-1 basis-52">
                      {o.brandNames.join(", ")}
                      <span className="block text-sm text-ink-muted">
                        {dateTimeText(o.createdAt, timeZone)} · {o.locationName}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatPence(o.totalPence)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
