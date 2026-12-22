import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/storefront/BackLink";
import { BasketBar } from "@/components/storefront/BasketBar";
import { BrandSwitcher } from "@/components/storefront/BrandSwitcher";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { ProductCard } from "@/components/storefront/ProductCard";
import { BrandTheme } from "@/components/ui/BrandTheme";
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
        <header className="rounded-lg bg-accent p-6 text-on-accent shadow-card">
          <h1 className="text-3xl font-bold">{brand.name}</h1>
          {brand.description && <p className="mt-1 text-pretty">{brand.description}</p>}
        </header>

        {categories.length === 0 ? (
          <EmptyCard icon="pot" title="Nothing on the menu yet">
            Please check back soon.
          </EmptyCard>
        ) : (
          <>
            {categories.length > 1 && (
              <nav aria-label="Menu sections">
                <ul className="flex flex-wrap gap-2">
                  {categories.map((c) => (
                    <li key={c.id}>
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
              <section key={c.id} id={`category-${c.id}`} aria-labelledby={`category-${c.id}-title`} className="flex scroll-mt-4 flex-col gap-4">
                <h2 id={`category-${c.id}-title`} className="text-2xl font-bold text-ink">
                  {c.name}
                </h2>
                <ul className="grid gap-4 sm:grid-cols-2">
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
