import Link from "next/link";
import { Suspense } from "react";
import { QuoteSettingsForm } from "@/components/staff/CateringItemForm";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPence } from "@/lib/money";
import type { CateringItem, CateringMenu } from "@/lib/quotes";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function CateringPackagesPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading packages…" rows={4} />}>
      <Packages />
    </Suspense>
  );
}

async function Packages() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see catering packages." />;
  const { items, settings } = unwrap(await staffGet<CateringMenu>("/v1/catering-menu"));
  const packages = items.filter((i) => i.kind === "package");
  const extras = items.filter((i) => i.kind !== "package");
  return (
    <>
      <PageHeader title="Packages and prices" back={{ href: "/staff/catering", label: "Catering enquiries" }}>
        <ButtonLink href="/staff/catering/packages/new">Add a package or extra</ButtonLink>
      </PageHeader>
      <p className="text-ink">Quotes are made from these. A change only counts for new quotes.</p>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Items title="Packages" items={packages} empty="No packages yet: a quote needs one." />
        <Items title="Extras" items={extras} empty="No extras yet" />
      </div>
      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink">Rules for quotes</h2>
        <QuoteSettingsForm settings={settings} />
      </Card>
    </>
  );
}

function Items({ title, items, empty }: { title: string; items: CateringItem[]; empty: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold text-ink">{title}</h2>
      {items.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((i) => (
            <li key={i.id}>
              <Card className="flex flex-col gap-1 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/staff/catering/packages/${i.id}`} className="font-semibold text-primary-700 underline">
                    {i.name}
                  </Link>
                  {!i.isActive && <Badge>Switched off</Badge>}
                </div>
                <p className="text-ink">
                  {formatPence(i.pricePence)}
                  {i.kind !== "fixed" && " per guest"}
                  {i.kind === "package" && `, from ${i.minGuests.toLocaleString("en-GB")} guests`}
                </p>
                {i.description && <p className="text-sm text-ink-muted">{i.description}</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
