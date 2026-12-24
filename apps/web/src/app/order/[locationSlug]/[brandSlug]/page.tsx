import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/storefront/BackLink";
import { BasketBar } from "@/components/storefront/BasketBar";
import { BrandSwitcher } from "@/components/storefront/BrandSwitcher";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { ProductCard } from "@/components/storefront/ProductCard";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { cx } from "@/components/ui/cx";
import { PictureSpot } from "@/components/ui/FoodPicture";
import { LoadingState } from "@/components/ui/states";
import { getStorefrontLocation, getStorefrontMenu } from "@/lib/storefront";

export default function BrandMenuPage({ params }: PageProps<"/order/[locationSlug]/[brandSlug]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading menu…" rows={6} />}>
      <BrandMenu params={params} />
    </Suspense>
  );
}

async function BrandMenu({ params }: { params: Promise<{ locationSlug: string; brandSlug: string }> }) {
  const { locationSlug, brandSlug } = await params;
  const [found, menu] = await Promise.all([getStorefrontLocation(locationSlug), getStorefrontMenu(locationSlug, brandSlug)]);
  if (!found || !menu) notFound();
  const { location } = found;
  const { brand, categories } = menu;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <BackLink href={`/order/${location.slug}`}>{location.name}</BackLink>
        <BrandSwitcher locationSlug={location.slug} brands={location.brands} current={brand.slug} />
      </div>

      <BrandTheme color={brand.primaryColor} className="flex flex-col gap-6">
        <header className="flex items-center justify-between gap-4 rounded-lg bg-accent px-5 py-4 text-on-accent shadow-card sm:px-8 sm:py-6">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold wrap-anywhere sm:text-5xl">{brand.name}</h1>
            {brand.description && <p className="mt-1 text-pretty sm:text-lg">{brand.description}</p>}
          </div>
          <PictureSpot picture={brand.picture} className="size-20 sm:size-32" />
        </header>

        {categories.length === 0 ? (
          <EmptyCard icon="pot" title="Nothing on the menu yet">
            Please check back soon.
          </EmptyCard>
        ) : (
          <>
            {categories.length > 1 && (
              <nav aria-label="Menu sections" className="sticky top-0 z-10 -mx-4 -my-3 border-b border-border bg-canvas/95 backdrop-blur">
                {/* One row that scrolls sideways, so it never covers the menu. */}
                <ul className="flex gap-2 overflow-x-auto px-4 py-3">
                  {categories.map((c) => (
                    <li key={c.id} className="shrink-0">
                      <a
                        href={`#category-${c.id}`}
                        className="inline-flex min-h-11 items-center rounded-full border border-border-strong bg-surface px-4 font-semibold text-ink hover:bg-primary-50"
                      >
                        {c.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {categories.map((c) => (
              <section key={c.id} id={`category-${c.id}`} aria-labelledby={`category-${c.id}-title`} className="flex scroll-mt-24 flex-col gap-4">
                <h2 id={`category-${c.id}-title`} className="text-2xl font-bold text-ink">
                  {c.name}
                </h2>
                <ul className={cx("grid gap-3 sm:gap-4 md:grid-cols-2", c.products.length > 2 && "xl:grid-cols-3")}>
                  {c.products.map((p) => (
                    <li key={p.id}>
                      <ProductCard product={p} brand={brand} locationSlug={location.slug} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </BrandTheme>
      <BasketBar locationSlug={location.slug} />
    </div>
  );
}
