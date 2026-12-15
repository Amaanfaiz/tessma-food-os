import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckoutView } from "@/components/storefront/CheckoutView";
import { LoadingState } from "@/components/ui/states";
import { getCollectionSlots, getStorefrontLocation } from "@/lib/storefront";

export const metadata = { title: "Checkout" };

export default function CheckoutPage({ params }: PageProps<"/order/[locationSlug]/checkout">) {
  return (
    <Suspense fallback={<LoadingState label="Loading checkout…" />}>
      <Checkout params={params} />
    </Suspense>
  );
}

async function Checkout({ params }: { params: Promise<{ locationSlug: string }> }) {
  const { locationSlug } = await params;
  const [found, slots] = await Promise.all([getStorefrontLocation(locationSlug), getCollectionSlots(locationSlug)]);
  if (!found || !slots) notFound();
  return <CheckoutView locationSlug={found.location.slug} locationName={found.location.name} slots={slots} />;
}
