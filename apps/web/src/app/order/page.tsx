import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Card } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/states";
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
        <h1 className="text-3xl font-bold text-ink">{shop.name}</h1>
        <p className="text-ink-muted">Choose a kitchen to see what it’s cooking.</p>
      </header>
      {shop.locations.length === 0 ? (
        <EmptyState title="No kitchens are open for orders right now">Please check back later.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shop.locations.map((l) => (
            <li key={l.slug}>
              <Card className="flex h-full flex-col gap-2">
                <h2 className="text-xl font-bold text-ink">
                  <Link href={`/order/${l.slug}`} className="hover:underline">
                    {l.name}
                  </Link>
                </h2>
                <p className="text-ink-muted">
                  {l.addressLine1}, {l.city} {l.postcode}
                </p>
                <p className="text-ink">
                  {l.brands.length === 0 ? "No menus here yet" : l.brands.map((b) => b.name).join(" · ")}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
