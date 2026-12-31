import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckoutView } from "@/components/storefront/CheckoutView";
import { LoadingState } from "@/components/ui/states";
import { getCustomer } from "@/lib/customer-session";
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
  const [found, slots, customer] = await Promise.all([getStorefrontLocation(locationSlug), getCollectionSlots(locationSlug), getCustomer()]);
  if (!found || !slots) notFound();
  return (
    <CheckoutView
      key={customer?.id ?? "guest"} // never one person's details in another's form
      locationSlug={found.location.slug}
      locationName={found.location.name}
      slots={slots}
      delivery={found.location.delivery}
      stripeKey={process.env.STRIPE_PUBLISHABLE_KEY || null} // made to be public; without it payments are simulated
      customer={customer && { name: customer.name, phone: customer.phone }}
    />
  );
}
