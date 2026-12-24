import { Suspense } from "react";
import { CustomerList } from "@/components/staff/CustomerList";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/Tabs";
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
      <Tabs label="Customer lists" tabs={VIEWS.map((v) => ({ href: `/staff/customers?view=${v.key}`, label: v.label, current: v.key === view.key }))} />
      <p className="text-ink">{view.about(first.rules)}</p>
      <CustomerList key={view.key} view={view.key} label={view.label} first={first} timeZone={unwrap(locations)[0]?.timeZone ?? "Europe/London"} />
    </>
  );
}
