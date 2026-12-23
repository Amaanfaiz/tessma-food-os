import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { SalesChart } from "@/components/staff/SalesChart";
import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { formatPence } from "@/lib/money";
import { averageOrder, change, columns, orderCount, PERIODS, type SalesReport } from "@/lib/sales";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

type Props = PageProps<"/staff/sales">;

export default function SalesPage(props: Props) {
  return (
    <>
      <PageHeader title="Sales" />
      <Suspense fallback={<LoadingState label="Loading sales…" rows={4} />}>
        <Sales {...props} />
      </Suspense>
    </>
  );
}

async function Sales({ searchParams }: Props) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see sales." />;
  const query = await searchParams;
  const period = PERIODS.find((p) => String(p.days) === query.days) ?? PERIODS[1];
  const locations = unwrap(await staffGet<Location[]>("/v1/locations"));
  const location = locations.find((l) => l.id === query.kitchen); // unknown: all kitchens
  const report = unwrap(await staffGet<SalesReport>(`/v1/reports/sales?days=${period.days}${location ? `&locationId=${location.id}` : ""}`));
  const { totals, previous } = report;
  const href = (days: number, kitchen?: string) => `/staff/sales?days=${days}${kitchen ? `&kitchen=${kitchen}` : ""}`;

  return (
    <>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <Choices label="Period" options={PERIODS.map((p) => ({ label: p.label, href: href(p.days, location?.id), current: p === period }))} />
        {locations.length > 1 && (
          <Choices
            label="Kitchen"
            options={[
              { label: "All kitchens", href: href(period.days), current: !location },
              ...locations.map((l) => ({ label: l.name, href: href(period.days, l.id), current: l === location })),
            ]}
          />
        )}
      </div>

      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="font-semibold text-ink-muted">Sales</p>
          <p className="text-5xl font-bold text-ink">{formatPence(totals.salesPence)}</p>
          <p className="mt-1 text-sm text-ink-muted">Including {formatPence(totals.vatPence)} VAT</p>
          {totals.discountPence > 0 && <p className="text-sm text-ink-muted">After {formatPence(totals.discountPence)} of discounts</p>}
          {totals.deliveryPence > 0 && <p className="text-sm text-ink-muted">With {formatPence(totals.deliveryPence)} of delivery fees, which no brand or dish counts</p>}
          <p className="text-sm text-ink">{change(totals.salesPence, previous.salesPence, period.before)}</p>
        </Card>
        <Stat label="Orders" value={totals.orders.toLocaleString("en-GB")} note={change(totals.orders, previous.orders, period.before)} />
        <Stat label="Average order" value={averageOrder(totals)} note={previous.orders === 0 ? "Nothing to compare with yet" : `${averageOrder(previous)} ${period.days === 1 ? "" : "in "}${period.before}`} />
      </section>

      {totals.orders === 0 ? (
        <EmptyState title="No sales in this period">Paid orders show up here as soon as they are placed.</EmptyState>
      ) : (
        <>
          {period.days > 1 && (
            <Panel title={period.days > 28 ? "Sales per week" : "Sales per day"}>
              <SalesChart columns={columns(report.days)} title={period.days > 28 ? "Sales per week" : "Sales per day"} />
            </Panel>
          )}
          <div className="grid items-start gap-4 md:grid-cols-2">
            <Panel title="By brand">
              <Bars rows={report.brands} />
            </Panel>
            {locations.length > 1 && !location && (
              <Panel title="By kitchen">
                <Bars rows={report.locations} />
              </Panel>
            )}
            <Panel title="Best sellers">
              <table className="w-full text-left text-ink">
                <caption className="sr-only">The dishes that brought in the most, best first</caption>
                <thead className="border-b border-border text-sm text-ink-muted">
                  <tr>
                    <th scope="col" className="py-2 font-semibold">Dish</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Sold</th>
                    <th scope="col" className="py-2 text-right font-semibold">Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {report.products.map((p) => (
                    <tr key={p.id} className="border-b border-border align-top last:border-0">
                      <th scope="row" className="py-2 font-medium">
                        {p.name}
                        <span className="block text-sm font-normal text-ink-muted">{p.brandName}</span>
                      </th>
                      <td className="px-3 py-2 text-right tabular-nums">{p.quantity.toLocaleString("en-GB")}</td>
                      <td className="py-2 text-right tabular-nums">{formatPence(p.salesPence)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
        </>
      )}
      <p className="text-sm text-ink-muted">
        Paid orders, on the day they were placed. Cancelled orders and unfinished payments don’t count. The comparison runs up to the same time of day.
      </p>
    </>
  );
}

function Choices({ label, options }: { label: string; options: { label: string; href: string; current: boolean }[] }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {options.map((o) => (
          <li key={o.href}>
            <Link
              href={o.href}
              aria-current={o.current ? "page" : undefined}
              className={cx(
                "inline-flex min-h-11 items-center rounded-md border px-4 font-semibold",
                o.current ? "border-primary-600 bg-primary-50 text-primary-700" : "border-border-strong bg-surface text-ink hover:bg-canvas",
              )}
            >
              {o.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card className="p-5">
      <p className="font-semibold text-ink-muted">{label}</p>
      <p className="text-3xl font-bold text-ink">{value}</p>
      <p className="mt-1 text-sm text-ink">{note}</p>
    </Card>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-xl font-bold text-ink">{title}</h2>
      {children}
    </Card>
  );
}

/** Every value is written out, so the bars only have to show the proportions. */
function Bars({ rows }: { rows: { id: string; name: string; orders: number; salesPence: number }[] }) {
  const most = Math.max(...rows.map((r) => r.salesPence), 1);
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="flex justify-between gap-3">
            <span className="font-medium text-ink">
              {r.name} <span className="text-sm font-normal text-ink-muted">{orderCount(r.orders)}</span>
            </span>
            <span className="tabular-nums text-ink">{formatPence(r.salesPence)}</span>
          </div>
          <div aria-hidden="true" className="mt-1 h-3 rounded-r-[4px] bg-primary-600" style={{ width: `${(r.salesPence / most) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}
