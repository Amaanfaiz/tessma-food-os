import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BasketBar } from "@/components/storefront/BasketBar";
import { BrandSwitcher } from "@/components/storefront/BrandSwitcher";
import { ProductCard } from "@/components/storefront/ProductCard";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { EmptyState, LoadingState } from "@/components/ui/states";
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href={`/order/${location.slug}`} className="inline-flex min-h-11 items-center self-start text-primary-700 underline">
          {location.name}
        </Link>
        <BrandSwitcher locationSlug={location.slug} brands={location.brands} current={brand.slug} />
      </div>

      <BrandTheme color={brand.primaryColor} className="flex flex-col gap-8">
        <header className="rounded-lg bg-accent p-6 text-on-accent">
          <h1 className="text-3xl font-bold">{brand.name}</h1>
          {brand.description && <p className="mt-1 text-lg">{brand.description}</p>}
        </header>

        {categories.length === 0 ? (
          <EmptyState title="Nothing on the menu yet">Please check back soon.</EmptyState>
        ) : (
          <>
            {categories.length > 1 && (
              <nav aria-label="Menu sections" className="overflow-x-auto">
                <ul className="flex gap-2">
                  {categories.map((c) => (
                    <li key={c.id}>
                      <a
                        href={`#category-${c.id}`}
                        className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border-strong px-4 font-semibold text-ink hover:bg-canvas"
                      >
                        {c.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {categories.map((c) => (
              <section key={c.id} id={`category-${c.id}`} aria-labelledby={`category-${c.id}-title`} className="flex scroll-mt-4 flex-col gap-3">
                <h2 id={`category-${c.id}-title`} className="text-2xl font-bold text-ink">
                  {c.name}
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2">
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
