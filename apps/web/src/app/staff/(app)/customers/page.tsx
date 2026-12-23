import Link from "next/link";
import { Suspense } from "react";
import { CustomerList } from "@/components/staff/CustomerList";
import { PageHeader } from "@/components/staff/PageHeader";
import { cx } from "@/components/ui/cx";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { apiRequest, type Location } from "@/lib/api";
import { VIEWS, type CustomerPage } from "@/lib/customer-list";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

type Props = PageProps<"/staff/customers">;

export default function CustomersPage(props: Props) {
  return (
    <>
      <PageHeader title="Customers" />
      <Suspense fallback={<LoadingState label="Loading customers…" rows={4} />}>
        <Customers {...props} />
      </Suspense>
    </>
  );
}

async function Customers({ searchParams }: Props) {
  const { me, token } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see customers." />;
  const query = await searchParams;
  const view = VIEWS.find((v) => v.key === query.view) ?? VIEWS[0];
  const [page, locations] = await Promise.all([
    apiRequest<CustomerPage>("/v1/customers/search", { method: "POST", token, body: { view: view.key } }),
    staffGet<Location[]>("/v1/locations"),
  ]);
  const first = unwrap(page);
  return (
    <>
      <nav aria-label="Customer lists">
        <ul className="flex flex-wrap gap-2">
          {VIEWS.map((v) => (
            <li key={v.key}>
              <Link
                href={`/staff/customers?view=${v.key}`}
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
      <p className="text-ink">{view.about(first.rules)}</p>
      <CustomerList key={view.key} view={view.key} label={view.label} first={first} timeZone={unwrap(locations)[0]?.timeZone ?? "Europe/London"} />
    </>
  );
}
