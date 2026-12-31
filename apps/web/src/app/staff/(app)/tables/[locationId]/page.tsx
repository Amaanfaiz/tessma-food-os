import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/staff/AutoRefresh";
import { PageHeader } from "@/components/staff/PageHeader";
import { FloorList } from "@/components/tables/FloorList";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";
import type { Floor } from "@/lib/tables";

type Props = PageProps<"/staff/tables/[locationId]">;

export default function FloorPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState label="Loading the tables…" rows={4} />}>
      <Tables {...props} />
    </Suspense>
  );
}

async function Tables({ params }: Props) {
  const { locationId } = await params;
  const { me } = await requireStaff();
  const result = await staffGet<Floor>(`/v1/locations/${encodeURIComponent(locationId)}/tables`);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const floor = unwrap(result);
  const tables = floor.tables.filter((t) => t.isActive);
  const inUse = tables.filter((t) => t.bill).length;
  return (
    <>
      <PageHeader title={`Tables · ${floor.location.name}`}>
        {tables.length > 0 && (
          <p className="text-lg text-ink">
            {inUse} of {tables.length} in use
          </p>
        )}
      </PageHeader>
      <AutoRefresh />
      {tables.length > 0 ? (
        <FloorList floor={{ ...floor, tables }} />
      ) : (
        <EmptyState title="No tables yet">
          {runsKitchens(me.user.role) ? (
            <Link href={`/staff/locations/${floor.location.id}#tables`} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
              Add tables to this kitchen
            </Link>
          ) : (
            "An admin or your manager can add them."
          )}
        </EmptyState>
      )}
    </>
  );
}
