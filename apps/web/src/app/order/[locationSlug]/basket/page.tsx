import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BasketView } from "@/components/storefront/BasketView";
import { OrdersOffNote } from "@/components/storefront/OrdersOffNote";
import { LoadingState } from "@/components/ui/states";
import { getStorefrontLocation } from "@/lib/storefront";

export const metadata = { title: "Basket" };

export default function BasketPage({ params }: PageProps<"/order/[locationSlug]/basket">) {
  return (
    <Suspense fallback={<LoadingState label="Loading basket…" />}>
      <Basket params={params} />
    </Suspense>
  );
}

async function Basket({ params }: { params: Promise<{ locationSlug: string }> }) {
  const { locationSlug } = await params;
  const found = await getStorefrontLocation(locationSlug);
  if (!found) notFound();
  const { location } = found;
  return (
    <BasketView
      locationSlug={location.slug}
      locationName={location.name}
      delivers={location.delivery === "on"}
      offNote={location.ordersOff && <OrdersOffNote location={location} basket />}
    />
  );
}
