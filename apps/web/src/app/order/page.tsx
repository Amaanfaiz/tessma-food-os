import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Card } from "@/components/ui/Card";
import { BrandImage } from "@/components/ui/FoodPhoto";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { LoadingState } from "@/components/ui/states";
import { getStorefront } from "@/lib/storefront";
import type { StorefrontLocation } from "@/lib/storefront-types";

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
  const brands = shop.locations.flatMap((l) => l.brands);
  // The second one: the first already leads the card of its kitchen, just below.
  const withPhoto = brands.filter((b) => b.photo);
  const cover = withPhoto[1] ?? withPhoto[0] ?? brands[0];
  const three = shop.locations.length % 3 === 0; // whole rows of three, otherwise two
  return (
    <div className="flex flex-col gap-8">
      <header className="-mx-4 -mt-6 grid overflow-hidden bg-panel text-on-panel sm:mx-0 sm:mt-0 sm:rounded-lg md:grid-cols-2">
        {cover && (
          <BrandTheme color={cover.primaryColor} className="md:order-2">
            <BrandImage photo={cover.photo} picture={cover.picture} sizes="(min-width: 768px) 36rem, 100vw" preload className="h-56 w-full sm:h-72 md:h-full md:min-h-96" />
          </BrandTheme>
        )}
        <div className="flex flex-col justify-center gap-3 px-4 py-6 sm:px-8 md:py-12">
          <p className="font-semibold">{shop.name}</p>
          <h1 className="text-4xl font-bold text-balance sm:text-5xl">Many brands. One order.</h1>
          {shop.locations.length > 0 && <p className="text-lg text-pretty">Choose a kitchen near you and put dishes from all its brands in one basket.</p>}
        </div>
      </header>

      {shop.locations.length === 0 ? (
        <EmptyCard icon="shop" title="No kitchens are open for orders right now">
          Please check back later.
        </EmptyCard>
      ) : (
        <section aria-labelledby="kitchens" className="flex flex-col gap-4">
          <h2 id="kitchens" className="text-2xl font-bold text-ink">
            Choose your kitchen
          </h2>
          <ul className={cx("grid grid-cols-1 gap-5", three ? "lg:grid-cols-3" : "md:grid-cols-2")}>
            {shop.locations.map((l) => (
              <li key={l.slug}>
                <KitchenCard location={l} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Card className="relative flex items-center justify-between gap-4 p-5 hover:border-border-strong">
        <div>
          <h2 className="text-xl font-semibold text-ink">
            <Link href="/catering" className="after:absolute after:inset-0 after:rounded-lg">
              Catering for an event
            </Link>
          </h2>
          <p className="text-ink-muted">Weddings, office lunches and parties. Tell us what you’re planning.</p>
        </div>
        <Icon name="arrow-right" className="size-6 text-gold" />
      </Card>
    </div>
  );
}

function KitchenCard({ location: l }: { location: StorefrontLocation }) {
  const shown = l.brands.slice(0, 3);
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-card hover:border-border-strong">
      {shown.length > 0 && (
        <div className="flex h-40 gap-0.5">
          {shown.map((b, i) => (
            <BrandTheme key={b.slug} color={b.primaryColor} className={cx("min-w-0", i === 0 ? "flex-2" : "flex-1")}>
              <BrandImage photo={b.photo} picture={b.picture} sizes="(min-width: 768px) 16rem, 50vw" className="h-full" />
            </BrandTheme>
          ))}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1 p-5">
        <h3 className="flex items-start justify-between gap-2 text-xl/snug font-semibold text-ink">
          {/* The link covers the whole card, but is read out as just the kitchen's name. */}
          <Link href={`/order/${l.slug}`} className="after:absolute after:inset-0 after:rounded-lg">
            {l.name}
          </Link>
          <Icon name="arrow-right" className="size-6 shrink-0 text-gold" />
        </h3>
        <p className="text-ink-muted">
          {l.addressLine1}, {l.city} <span className="whitespace-nowrap">{l.postcode}</span>
        </p>
        <p className="pt-1 text-ink">{l.brands.length === 0 ? "No menus here yet" : l.brands.map((b) => b.name).join(" · ")}</p>
        <p className="mt-auto pt-2 text-sm font-semibold text-ink">{l.ordersOff ? <Badge tone="warning">Not taking orders right now</Badge> : serviceText(l)}</p>
      </div>
    </div>
  );
}

const serviceText = (l: StorefrontLocation) => (l.delivery === "on" ? "Collection and delivery" : l.delivery === "paused" ? "Collection. Delivery is paused" : "Collection");
