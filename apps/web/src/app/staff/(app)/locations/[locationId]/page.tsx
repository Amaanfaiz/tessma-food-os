import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CollectionSettingsForm } from "@/components/staff/CollectionSettingsForm";
import { LocationBrandsForm, LocationForm } from "@/components/staff/LocationForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { StationsForm } from "@/components/staff/StationsForm";
import { Badge } from "@/components/ui/Badge";
import { LoadingState } from "@/components/ui/states";
import type { Brand, CollectionSettings, Location } from "@/lib/api";
import type { StationSetup } from "@/lib/order-types";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { WEEKDAYS } from "@/lib/weekdays";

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
  const [result, brands, collection, stations] = await Promise.all([
    staffGet<Location>(`/v1/locations/${encodeURIComponent(locationId)}`),
    staffGet<Brand[]>("/v1/brands"),
    staffGet<CollectionSettings>(`/v1/locations/${encodeURIComponent(locationId)}/collection-settings`),
    staffGet<StationSetup>(`/v1/locations/${encodeURIComponent(locationId)}/stations`),
  ]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const location = unwrap(result);
  const allBrands = unwrap(brands);
  const settings = unwrap(collection);
  const setup = unwrap(stations);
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
          <section aria-labelledby="collection-heading" className="flex flex-col gap-4">
            <h2 id="collection-heading" className="text-xl font-bold text-ink">
              Opening hours and collection
            </h2>
            <CollectionSettingsForm locationId={location.id} settings={settings} />
          </section>
          <section aria-labelledby="stations-heading" className="flex flex-col gap-4">
            <h2 id="stations-heading" className="text-xl font-bold text-ink">
              Kitchen stations
            </h2>
            <StationsForm locationId={location.id} setup={setup} />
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
          <h2 className="mt-4 text-xl font-bold text-ink">Opening hours</h2>
          <ul>
            {WEEKDAYS.map(({ weekday, name }) => {
              const h = settings.hours.find((x) => x.weekday === weekday);
              return (
                <li key={weekday}>
                  {name}: {h ? `${h.opens} to ${h.closes}` : "closed"}
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-ink-muted">Only admins can change locations.</p>
        </div>
      )}
    </>
  );
}
