import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BasketBar } from "@/components/storefront/BasketBar";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { getStorefrontLocation } from "@/lib/storefront";

export default function LocationBrandsPage({ params }: PageProps<"/order/[locationSlug]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading brands…" />}>
      <LocationBrands params={params} />
    </Suspense>
  );
}

async function LocationBrands({ params }: { params: Promise<{ locationSlug: string }> }) {
  const { locationSlug } = await params;
  const found = await getStorefrontLocation(locationSlug);
  if (!found) notFound();
  const { location } = found;
  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link href="/order" className="inline-flex min-h-11 items-center text-primary-700 underline">
          All kitchens
        </Link>
        <h1 className="text-3xl font-bold text-ink">{location.name}</h1>
        <p className="text-ink-muted">
          {location.addressLine1}, {location.city} {location.postcode}
        </p>
      </header>
      {location.brands.length === 0 ? (
        <EmptyState title="No menus here yet">This kitchen isn’t serving any brands right now.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {location.brands.map((b) => (
            <li key={b.slug}>
              <BrandTheme color={b.primaryColor} className="h-full">
                <Link
                  href={`/order/${location.slug}/${b.slug}`}
                  className="flex h-full min-h-28 flex-col justify-end gap-1 rounded-lg bg-accent p-5 text-on-accent shadow-card hover:brightness-95"
                >
                  <span className="text-2xl font-bold">{b.name}</span>
                  {b.description && <span>{b.description}</span>}
                </Link>
              </BrandTheme>
            </li>
          ))}
        </ul>
      )}
      <BasketBar locationSlug={location.slug} />
    </div>
  );
}
