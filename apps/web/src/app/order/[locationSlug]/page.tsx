import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BasketBar } from "@/components/storefront/BasketBar";
import { DeliveryCheck } from "@/components/storefront/DeliveryCheck";
import { DishRow } from "@/components/storefront/DishRow";
import { DishSearch } from "@/components/storefront/DishSearch";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { OrdersOffNote } from "@/components/storefront/OrdersOffNote";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { cx } from "@/components/ui/cx";
import { BrandImage } from "@/components/ui/FoodPhoto";
import { Icon } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/states";
import { dishesOf } from "@/lib/dish-search";
import type { StorefrontLocation } from "@/lib/storefront-types";
import { getPopularDishes, getStorefrontLocation, getStorefrontMenu } from "@/lib/storefront";

export default function LocationBrandsPage({ params, searchParams }: PageProps<"/order/[locationSlug]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading brands…" />}>
      <LocationBrands params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LocationBrands({ params, searchParams }: { params: Promise<{ locationSlug: string }>; searchParams: PageProps<"/order/[locationSlug]">["searchParams"] }) {
  const { locationSlug } = await params;
  const found = await getStorefrontLocation(locationSlug);
  if (!found) notFound();
  const { location } = found;
  const [menus, popular, search] = await Promise.all([
    Promise.all(location.brands.map((b) => getStorefrontMenu(location.slug, b.slug).catch(() => null))),
    getPopularDishes(location.slug),
    searchParams,
  ]);
  const dishes = menus.flatMap((m) => (m ? dishesOf(m) : []));
  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-card sm:px-6 sm:py-4">
        <Icon name="pin" className="size-7 text-gold" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-balance text-ink sm:text-3xl">{location.name}</h1>
          <p className="text-sm text-ink-muted sm:text-base">
            {location.addressLine1}, {location.city} <span className="whitespace-nowrap">{location.postcode}</span>
          </p>
        </div>
        <Link href="/order" className="inline-flex min-h-11 shrink-0 items-center rounded-md px-2 font-semibold text-gold hover:underline">
          Change<span className="sr-only"> kitchen</span>
        </Link>
      </header>
      <OrdersOffNote location={location} />
      {dishes.length > 0 ? (
        // Started again when a link brings other filters.
        <DishSearch key={JSON.stringify(search)} locationSlug={location.slug} dishes={dishes} popular={popular} place={location.name} incomplete={menus.includes(null)}>
          <Brands location={location} />
        </DishSearch>
      ) : (
        <Brands location={location} />
      )}
      <BasketBar locationSlug={location.slug} />
    </div>
  );
}

/** The page while nobody is searching. */
function Brands({ location }: { location: StorefrontLocation }) {
  // Three (or five and more) stand in rows of three; two and four go two by two.
  const three = location.brands.length === 3 || location.brands.length > 4;
  return (
    <div className="flex flex-col gap-8">
      {location.brands.length === 0 ? (
        <EmptyCard icon="shop" title="No menus here yet">
          This kitchen isn’t serving any brands right now.
        </EmptyCard>
      ) : (
        <section aria-labelledby="brands" className="flex flex-col gap-4">
          <div>
            <h2 id="brands" className="text-2xl font-bold text-ink">
              What are you hungry for?
            </h2>
            {location.brands.length > 1 && <p className="text-pretty text-ink-muted">Dishes from every brand can go in one basket.</p>}
          </div>
          <ul className={cx("grid grid-cols-1 gap-5", three ? "sm:grid-cols-2 lg:grid-cols-3" : "md:grid-cols-2")}>
            {location.brands.map((b, i) => (
              <li key={b.slug}>
                <BrandTheme color={b.primaryColor} className="h-full">
                  <Link
                    href={`/order/${location.slug}/${b.slug}`}
                    className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-card hover:border-border-strong"
                  >
                    <BrandImage photo={b.photo} picture={b.picture} sizes="(min-width: 768px) 36rem, 100vw" preload={i === 0} className="h-48 sm:h-56" />
                    <span className="flex flex-1 items-start justify-between gap-3 p-5">
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-heading text-2xl font-bold wrap-anywhere text-ink">{b.name}</span>
                        {b.description && <span className="text-pretty text-ink-muted">{b.description}</span>}
                      </span>
                      <Icon name="arrow-right" className="mt-1 size-6 shrink-0 text-gold" />
                    </span>
                  </Link>
                </BrandTheme>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Suspense>
        <DishRow location={location} />
      </Suspense>
      {location.delivery === "on" && <DeliveryCheck key={location.slug} locationSlug={location.slug} />}
      {location.delivery === "paused" && <p className="text-ink-muted">Delivery is paused right now. You can still collect your order.</p>}
    </div>
  );
}
