import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LocationBrandsForm, LocationForm } from "@/components/staff/LocationForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { LoadingState } from "@/components/ui/states";
import type { Brand, Location } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function LocationPage({ params }: PageProps<"/staff/locations/[locationId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading location…" rows={4} />}>
      <LocationDetail params={params} />
    </Suspense>
  );
}

async function LocationDetail({ params }: { params: Promise<{ locationId: string }> }) {
  const { locationId } = await params;
  const { me } = await requireStaff();
  const [result, brands] = await Promise.all([
    staffGet<Location>(`/v1/locations/${encodeURIComponent(locationId)}`),
    staffGet<Brand[]>("/v1/brands"),
  ]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const location = unwrap(result);
  const allBrands = unwrap(brands);
  const isAdmin = me.user.role === "admin";
  return (
    <>
      <PageHeader title={location.name} back={{ href: "/staff/locations", label: "Locations" }}>
        {!location.isActive && <Badge tone="warning">Inactive</Badge>}
      </PageHeader>
      {isAdmin ? (
        <div className="grid gap-10 lg:grid-cols-2">
          <section aria-labelledby="details-heading" className="flex flex-col gap-4">
            <h2 id="details-heading" className="text-xl font-bold text-ink">
              Details
            </h2>
            <LocationForm location={location} companies={[]} />
          </section>
          <section aria-labelledby="brands-heading" className="flex flex-col gap-4">
            <h2 id="brands-heading" className="text-xl font-bold text-ink">
              Brands
            </h2>
            <LocationBrandsForm location={location} brands={allBrands} />
          </section>
        </div>
      ) : (
        <div className="flex flex-col gap-2 text-ink">
          <p>
            {location.addressLine1}, {location.city} {location.postcode}
          </p>
          <p>
            Brands:{" "}
            {allBrands
              .filter((b) => location.brandIds.includes(b.id))
              .map((b) => b.name)
              .join(", ") || "none yet"}
          </p>
          <p className="text-sm text-ink-muted">Only admins can change locations.</p>
        </div>
      )}
    </>
  );
}
