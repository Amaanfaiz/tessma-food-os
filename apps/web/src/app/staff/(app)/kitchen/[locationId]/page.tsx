import { notFound } from "next/navigation";
import { Suspense } from "react";
import { KitchenDisplay } from "@/components/kitchen/KitchenDisplay";
import { PageHeader } from "@/components/staff/PageHeader";
import { LoadingState } from "@/components/ui/states";
import { ALL, NO_STATION } from "@/lib/kitchen-view";
import type { KitchenBoard } from "@/lib/order-types";
import { staffGet, unwrap } from "@/lib/session";

type Props = PageProps<"/staff/kitchen/[locationId]">;

export default function KitchenDisplayPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState label="Loading orders…" rows={4} />}>
      <Display {...props} />
    </Suspense>
  );
}

async function Display({ params, searchParams }: Props) {
  const [{ locationId }, { station }] = await Promise.all([params, searchParams]);
  const result = await staffGet<KitchenBoard>(`/v1/locations/${encodeURIComponent(locationId)}/kitchen-board`);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const board = unwrap(result);
  // An old bookmark to a station that is gone falls back to every dish, never to an empty screen.
  const known = station === NO_STATION || board.stations.some((s) => s.id === station);
  return (
    <>
      <PageHeader title={board.location.name} />
      <KitchenDisplay key={board.location.id} initial={board} station={known ? String(station) : ALL} />
    </>
  );
}
