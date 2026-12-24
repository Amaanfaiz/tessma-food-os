import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Card } from "@/components/ui/Card";
import { FoodPicture } from "@/components/ui/FoodPicture";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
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
  const pictures = [...new Set(shop.locations.flatMap((l) => l.brands.map((b) => b.picture)))].filter((p) => p !== null).slice(0, 3);
  const three = shop.locations.length % 3 === 0; // whole rows of three, otherwise two
  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4 rounded-lg bg-primary-600 px-5 py-5 text-on-primary shadow-card sm:px-8 sm:py-6">
        <div>
          <h1 className="text-3xl font-bold text-balance sm:text-5xl">{shop.name}</h1>
          {shop.locations.length > 0 && <p className="mt-2 sm:text-lg">Choose a kitchen to see what it’s cooking.</p>}
        </div>
        {pictures.length > 0 && (
          <div className="flex shrink-0 items-center rounded-full bg-canvas px-5 py-3 max-sm:p-3">
            {pictures.map((p, i) => (
              <FoodPicture key={p} picture={p} className={i === 0 ? "size-14 sm:size-24" : "size-24 max-sm:hidden"} />
            ))}
          </div>
        )}
      </header>
      {shop.locations.length === 0 ? (
        <EmptyCard icon="shop" title="No kitchens are open for orders right now">
          Please check back later.
        </EmptyCard>
      ) : (
        <ul className={cx("grid grid-cols-1 gap-4", three ? "lg:grid-cols-3" : "md:grid-cols-2")}>
          {shop.locations.map((l) => (
            <li key={l.slug}>
              <Card className="relative flex h-full items-center gap-4 hover:border-border-strong">
                <div className="flex size-20 shrink-0 items-center justify-center self-start rounded-md bg-primary-50 sm:size-28 lg:size-20 xl:size-24">
                  <Image src="/pictures/shop.svg" alt="" width={120} height={120} unoptimized className="size-5/6" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 self-start">
                  <h2 className="flex items-start justify-between gap-2 text-lg/snug font-semibold text-ink">
                    {/* The link covers the whole card, but is read out as just the kitchen's name. */}
                    <Link href={`/order/${l.slug}`} className="after:absolute after:inset-0 after:rounded-lg">
                      {l.name}
                    </Link>
                    <Icon name="arrow-right" className="size-6 shrink-0 text-primary-600" />
                  </h2>
                  <p className="text-ink-muted">
                    {l.addressLine1}, {l.city} {l.postcode}
                  </p>
                  {l.brands.length === 0 ? (
                    <p className="pt-1 text-sm text-ink">No menus here yet</p>
                  ) : (
                    <ul aria-label="Brands" className="flex flex-wrap gap-1.5 pt-1">
                      {l.brands.map((b) => (
                        <li key={b.slug}>
                          <BrandTheme as="span" color={b.primaryColor}>
                            <Badge tone="accent">{b.name}</Badge>
                          </BrandTheme>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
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
