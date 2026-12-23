import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DriverDeliveries } from "@/components/driver/DriverDeliveries";
import { PageHeader } from "@/components/staff/PageHeader";
import { LoadingState } from "@/components/ui/states";
import { apiRequest } from "@/lib/api";
import type { DriverBoard } from "@/lib/driver";
import { requireAnyRole, unwrap } from "@/lib/session";

export const metadata: Metadata = { title: "Deliveries · Tessma Food OS", robots: { index: false } };

export default function DeliveriesPage() {
  return (
    <>
      <PageHeader title="Deliveries" />
      <Suspense fallback={<LoadingState label="Loading deliveries…" />}>
        <Deliveries />
      </Suspense>
    </>
  );
}

/** Drivers only: everyone else follows deliveries on the kitchen screen. */
async function Deliveries() {
  const { me, token } = await requireAnyRole();
  if (me.user.role !== "driver") redirect("/staff/kitchen");
  return <DriverDeliveries initial={unwrap(await apiRequest<DriverBoard>("/v1/driver/orders", { token }))} />;
}
