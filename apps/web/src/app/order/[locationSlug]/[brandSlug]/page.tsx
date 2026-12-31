import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BasketBar } from "@/components/storefront/BasketBar";
import { BrandSwitcher } from "@/components/storefront/BrandSwitcher";
import { DishSearch } from "@/components/storefront/DishSearch";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { OrdersOffNote } from "@/components/storefront/OrdersOffNote";
import { ProductCard } from "@/components/storefront/ProductCard";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { cx } from "@/components/ui/cx";
import { BrandImage } from "@/components/ui/FoodPhoto";
import { Icon } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/states";
import { getPopularDishes, getStorefrontLocation, getStorefrontMenu } from "@/lib/storefront";
import { suggestionsFor } from "@/lib/suggestions";

export default function BrandMenuPage({ params }: PageProps<"/order/[locationSlug]/[brandSlug]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading menu…" rows={6} />}>
      <BrandMenu params={params} />
    </Suspense>
  );
}

async function BrandMenu({ params }: { params: Promise<{ locationSlug: string; brandSlug: string }> }) {
  const { locationSlug, brandSlug } = await params;
  const [found, menu, popular] = await Promise.all([getStorefrontLocation(locationSlug), getStorefrontMenu(locationSlug, brandSlug), getPopularDishes(locationSlug)]);
  if (!found || !menu) notFound();
  const { location } = found;
  const { brand, categories } = menu;

  const dishes = categories.reduce((n, c) => n + c.products.length, 0);
  const facts = [
    { label: "Collect from", value: location.name },
    { label: "Delivery", value: location.delivery === "on" ? "Available" : location.delivery === "paused" ? "Paused" : "Not here" },
    { label: "On the menu", value: `${dishes} ${dishes === 1 ? "dish" : "dishes"}` },
  ];

  return (
    <div className="flex flex-col gap-4">
      <BrandTheme color={brand.primaryColor} className="flex flex-col gap-6">
        <header>
          <div className="relative -mx-4 -mt-6 sm:mx-0 sm:mt-0">
            <BrandImage
              photo={brand.photo}
              picture={brand.picture}
              sizes="(min-width: 1152px) 72rem, 100vw"
              preload
              className="h-72 w-full pb-16 sm:h-96 sm:rounded-lg"
            />
            <Link
              href={`/order/${location.slug}`}
              className="absolute top-4 left-4 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 font-semibold text-ink shadow-card hover:underline"
            >
              <Icon name="arrow-left" />
              {location.name}
            </Link>
          </div>
          <div className="relative mx-auto -mt-20 flex max-w-2xl flex-col gap-4 rounded-lg border border-border bg-surface px-4 py-5 text-center shadow-raised sm:-mt-24 sm:px-8 sm:py-6">
            <div>
              <h1 className="text-3xl font-bold wrap-anywhere text-ink sm:text-5xl">{brand.name}</h1>
              {brand.description && <p className="mt-1 text-pretty text-ink-muted sm:text-lg">{brand.description}</p>}
            </div>
            <dl className="grid grid-cols-3 divide-x divide-border border-t border-border pt-4">
              {facts.map((f) => (
                <div key={f.label} className="flex flex-col px-2">
                  <dt className="text-sm text-ink-muted">{f.label}</dt>
                  <dd className="font-semibold text-balance text-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>
        <OrdersOffNote location={location} />
        <BrandSwitcher locationSlug={location.slug} brands={location.brands} current={brand.slug} />

        {categories.length === 0 ? (
          <EmptyCard icon="pot" title="Nothing on the menu yet">
            Please check back soon.
          </EmptyCard>
        ) : (
          <DishSearch locationSlug={location.slug} menu={menu} popular={popular} place={brand.name} kitchenName={location.brands.length > 1 ? location.name : undefined}>
            {categories.length > 1 && (
              <nav aria-label="Menu sections" className="sticky top-0 z-10 -mx-4 -my-3 border-b border-border bg-canvas/95 backdrop-blur">
                {/* One row that scrolls sideways, so it never covers the menu. */}
                <ul className="flex gap-2 overflow-x-auto px-4 py-3">
                  {categories.map((c) => (
                    <li key={c.id} className="shrink-0">
                      <a
                        href={`#category-${c.id}`}
                        className="inline-flex min-h-11 items-center rounded-full border border-border-strong bg-surface px-4 font-semibold text-ink hover:border-ink"
                      >
                        {c.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <p className="rounded-md border border-border bg-surface px-4 py-3 text-ink-muted">
              <strong className="block text-ink">Do you have an allergy?</strong>
              Tell us at the checkout. The kitchen sees it before cooking.
            </p>
            {categories.map((c) => (
              <section key={c.id} id={`category-${c.id}`} aria-labelledby={`category-${c.id}-title`} className="flex scroll-mt-24 flex-col gap-4">
                <h2 id={`category-${c.id}-title`} className="text-2xl font-bold text-ink">
                  {c.name}
                </h2>
                <ul className={cx("grid gap-4", c.products.length > 1 && "md:grid-cols-2")}>
                  {c.products.map((p) => (
                    <li key={p.id} id={`dish-${p.id}`} className="scroll-mt-24">
                      <ProductCard product={p} brand={brand} locationSlug={location.slug} suggestions={p.optionGroups.length > 0 ? suggestionsFor(categories, p) : []} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </DishSearch>
        )}
      </BrandTheme>
      <BasketBar locationSlug={location.slug} />
    </div>
  );
}
