import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/storefront/BackLink";
import { BasketBar } from "@/components/storefront/BasketBar";
import { DeliveryCheck } from "@/components/storefront/DeliveryCheck";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { cx } from "@/components/ui/cx";
import { PictureSpot } from "@/components/ui/FoodPicture";
import { Icon } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/states";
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
  // Three (or five and more) stand in rows of three with the drawing below; two and four go two by two.
  const tall = location.brands.length === 3 || location.brands.length > 4;
  return (
    <div className="flex flex-col gap-6">
      <header>
        <BackLink href="/order">All kitchens</BackLink>
        <h1 className="mt-2 text-3xl font-bold text-balance text-ink">{location.name}</h1>
        <p className="mt-1 text-ink-muted">
          {location.addressLine1}, {location.city} {location.postcode}
        </p>
      </header>
      {location.brands.length > 1 && (
        <p className="text-pretty text-ink">Dishes from every brand can go in one basket.</p>
      )}
      {location.brands.length === 0 ? (
        <EmptyCard icon="shop" title="No menus here yet">
          This kitchen isn’t serving any brands right now.
        </EmptyCard>
      ) : (
        <ul className={cx("grid grid-cols-1 gap-4", tall ? "lg:grid-cols-3" : "md:grid-cols-2")}>
          {location.brands.map((b) => (
            <li key={b.slug}>
              <BrandTheme color={b.primaryColor} className="h-full">
                <Link
                  href={`/order/${location.slug}/${b.slug}`}
                  className={cx(
                    "flex h-full min-h-28 items-center justify-between gap-4 rounded-lg bg-accent p-5 text-on-accent shadow-card hover:brightness-95 sm:p-6",
                    tall && "lg:flex-col lg:items-stretch",
                  )}
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className={cx("flex items-center gap-3 font-heading text-xl font-bold min-[22rem]:text-2xl", tall && "lg:justify-between")}>
                      <span className="min-w-0 wrap-anywhere">{b.name}</span>
                      <Icon name="arrow-right" className="size-6 shrink-0" />
                    </span>
                    {b.description && <span className="text-pretty">{b.description}</span>}
                  </span>
                  <PictureSpot picture={b.picture} className={cx("size-16 min-[22rem]:size-20 sm:size-28", tall && "lg:size-36 lg:self-center")} />
                </Link>
              </BrandTheme>
            </li>
          ))}
        </ul>
      )}
      {location.delivery === "on" && <DeliveryCheck key={location.slug} locationSlug={location.slug} />}
      {location.delivery === "paused" && <p className="text-ink-muted">Delivery is paused right now. You can still collect your order.</p>}
      <BasketBar locationSlug={location.slug} />
    </div>
  );
}
