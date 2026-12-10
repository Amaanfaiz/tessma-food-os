import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/states";
import type { Brand, Location } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function LocationsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading locations…" />}>
      <Locations />
    </Suspense>
  );
}

async function Locations() {
  const { me } = await requireStaff();
  const [locations, brands] = await Promise.all([staffGet<Location[]>("/v1/locations"), staffGet<Brand[]>("/v1/brands")]);
  const brandName = new Map(unwrap(brands).map((b) => [b.id, b.name]));
  const list = unwrap(locations);
  const isAdmin = me.user.role === "admin";
  return (
    <>
      <PageHeader title="Locations">{isAdmin && <ButtonLink href="/staff/locations/new">New location</ButtonLink>}</PageHeader>
      {list.length === 0 ? (
        <EmptyState title="No locations yet">{isAdmin ? "Create the first location." : "An admin can add locations."}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((location) => (
            <li key={location.id}>
              <Card className="flex flex-col gap-1 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/staff/locations/${location.id}`} className="text-lg font-semibold text-ink underline-offset-4 hover:underline">
                    {location.name}
                  </Link>
                  {!location.isActive && <Badge tone="warning">Inactive</Badge>}
                </div>
                <p className="text-ink-muted">
                  {location.addressLine1}, {location.city} {location.postcode}
                </p>
                <p className="text-sm text-ink">
                  {location.brandIds.length === 0
                    ? "No brands trading here yet."
                    : `Brands: ${location.brandIds.map((id) => brandName.get(id) ?? "Unknown").join(", ")}`}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
