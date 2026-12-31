import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChooseKitchen } from "@/components/staff/ChooseKitchen";
import { PageHeader } from "@/components/staff/PageHeader";
import { PriceRequests } from "@/components/staff/PriceRequests";
import { EmptyState, LoadingState } from "@/components/ui/states";
import type { PriceRequest } from "@/lib/kitchen-dishes";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";

export default function DishesPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading kitchens…" />}>
      <Dishes />
    </Suspense>
  );
}

async function Dishes() {
  const { me } = await requireStaff({ brandManagers: true });
  if (me.looksAfter) redirect(`/staff/dishes/${me.looksAfter.kitchen.id}`);
  if (!runsKitchens(me.user.role)) return <EmptyState title="Only admins and managers can change dishes and prices." />;
  if (me.user.role !== "admin") return <ChooseKitchen screen="dishes" />;
  const requests = unwrap(await staffGet<PriceRequest[]>("/v1/price-requests"));
  return (
    <>
      <PageHeader title="Sold out and prices" />
      <PriceRequests requests={requests} />
      <ChooseKitchen screen="dishes" heading="Dishes of one kitchen" />
    </>
  );
}
