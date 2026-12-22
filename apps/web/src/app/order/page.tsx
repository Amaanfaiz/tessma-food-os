import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/states";
import { getStorefront } from "@/lib/storefront";

export default function OrderHome() {
  return (
    <Suspense fallback={<LoadingState label="Loading kitchens…" />}>
      <Locations />
    </Suspense>
  );
}

async function Locations() {
  await connection(); // read at request time (from the cache), never during the build
  const shop = await getStorefront();
  if (!shop) notFound();
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-balance text-ink">{shop.name}</h1>
        {shop.locations.length > 0 && <p className="mt-2 text-ink-muted">Choose a kitchen to see what it’s cooking.</p>}
      </header>
      {shop.locations.length === 0 ? (
        <EmptyCard icon="shop" title="No kitchens are open for orders right now">
          Please check back later.
        </EmptyCard>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shop.locations.map((l) => (
            <li key={l.slug}>
              <Card className="relative flex h-full items-center justify-between gap-4 hover:border-border-strong">
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="text-lg font-semibold text-ink">
                    {/* The link covers the whole card, but is read out as just the kitchen's name. */}
                    <Link href={`/order/${l.slug}`} className="after:absolute after:inset-0 after:rounded-lg">
                      {l.name}
                    </Link>
                  </h2>
                  <p className="text-ink-muted">
                    {l.addressLine1}, {l.city} {l.postcode}
                  </p>
                  <p className="pt-1 text-sm text-ink">{l.brands.length === 0 ? "No menus here yet" : l.brands.map((b) => b.name).join(", ")}</p>
                </div>
                <Icon name="arrow-right" className="size-6 text-primary-600" />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Card className="relative flex items-center justify-between gap-4 hover:border-border-strong">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            <Link href="/catering" className="after:absolute after:inset-0 after:rounded-lg">
              Catering for an event
            </Link>
          </h2>
          <p className="text-ink-muted">Weddings, office lunches and parties. Tell us what you’re planning.</p>
        </div>
        <Icon name="arrow-right" className="size-6 text-primary-600" />
      </Card>
    </div>
  );
}
