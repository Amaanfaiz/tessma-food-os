import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoAcceptSwitch } from "@/components/staff/AutoAcceptSwitch";
import { CollectionSettingsForm } from "@/components/staff/CollectionSettingsForm";
import { DeliverySettingsForm } from "@/components/staff/DeliverySettingsForm";
import { LocationBrandsForm, LocationForm } from "@/components/staff/LocationForm";
import { OnlineOrdersSwitch } from "@/components/staff/OnlineOrdersSwitch";
import { PageHeader } from "@/components/staff/PageHeader";
import { SpecialDaysForm, specialHours } from "@/components/staff/SpecialDaysForm";
import { StationsForm } from "@/components/staff/StationsForm";
import { TablesForm } from "@/components/staff/TablesForm";
import { Badge } from "@/components/ui/Badge";
import { LoadingState } from "@/components/ui/states";
import type { Brand, CollectionSettings, Location, SpecialDay } from "@/lib/api";
import { calendarDay } from "@/lib/collection-text";
import { termsText, type DeliverySettings } from "@/lib/delivery";
import type { StationSetup } from "@/lib/order-types";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";
import type { OrdersOff } from "@/lib/storefront-types";
import type { Floor } from "@/lib/tables";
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
  const [result, brands, collection, stations, special, deliveryResult, floor, online] = await Promise.all([
    staffGet<Location>(`/v1/locations/${encodeURIComponent(locationId)}`),
    staffGet<Brand[]>("/v1/brands"),
    staffGet<CollectionSettings>(`/v1/locations/${encodeURIComponent(locationId)}/collection-settings`),
    staffGet<StationSetup>(`/v1/locations/${encodeURIComponent(locationId)}/stations`),
    staffGet<SpecialDay[]>(`/v1/locations/${encodeURIComponent(locationId)}/special-days`),
    staffGet<DeliverySettings>(`/v1/locations/${encodeURIComponent(locationId)}/delivery`),
    staffGet<Floor>(`/v1/locations/${encodeURIComponent(locationId)}/tables`),
    staffGet<{ ordersOff: OrdersOff | null }>(`/v1/locations/${encodeURIComponent(locationId)}/online-orders`),
  ]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const location = unwrap(result);
  const allBrands = unwrap(brands);
  const settings = unwrap(collection);
  const setup = unwrap(stations);
  const specialDays = unwrap(special);
  const delivery = unwrap(deliveryResult);
  const { tables } = unwrap(floor);
  const isAdmin = me.user.role === "admin";
  const address = (
    <p className="text-ink">
      {location.addressLine1}, {location.city} {location.postcode}
    </p>
  );
  const brandNames =
    allBrands
      .filter((b) => location.brandIds.includes(b.id))
      .map((b) => b.name)
      .join(", ") || "None yet";
  return (
    <>
      <PageHeader title={location.name} back={{ href: "/staff/locations", label: "Locations" }}>
        {!location.isActive && <Badge tone="warning">Inactive</Badge>}
      </PageHeader>
      {runsKitchens(me.user.role) ? (
        <div className="grid gap-10 lg:grid-cols-2">
          <section aria-labelledby="details-heading" className="flex flex-col gap-4">
            <h2 id="details-heading" className="text-xl font-bold text-ink">
              Details
            </h2>
            {isAdmin ? <LocationForm location={location} companies={[]} /> : address}
          </section>
          <section aria-labelledby="brands-heading" className="flex flex-col gap-4">
            <h2 id="brands-heading" className="text-xl font-bold text-ink">
              Brands
            </h2>
            {isAdmin ? <LocationBrandsForm location={location} brands={allBrands} /> : <p className="text-ink">{brandNames}</p>}
            {!isAdmin && <p className="text-sm text-ink-muted">An admin changes the address and the brands.</p>}
          </section>
          <section aria-labelledby="collection-heading" className="flex flex-col gap-4">
            <h2 id="collection-heading" className="text-xl font-bold text-ink">
              Opening hours and collection
            </h2>
            <CollectionSettingsForm locationId={location.id} settings={settings} />
          </section>
          <section aria-labelledby="online-heading" className="flex flex-col gap-4">
            <h2 id="online-heading" className="text-xl font-bold text-ink">
              Online orders
            </h2>
            <OnlineOrdersSwitch locationId={location.id} timeZone={location.timeZone} off={unwrap(online).ordersOff} />
          </section>
          <section aria-labelledby="accepting-heading" className="flex flex-col gap-4">
            <h2 id="accepting-heading" className="text-xl font-bold text-ink">
              Accepting orders
            </h2>
            <AutoAcceptSwitch locationId={location.id} on={location.autoAccept} />
          </section>
          <section aria-labelledby="delivery-heading" className="flex flex-col gap-4 lg:order-last">
            <h2 id="delivery-heading" className="text-xl font-bold text-ink">
              Delivery
            </h2>
            <DeliverySettingsForm locationId={location.id} settings={delivery} canChangeAreas={isAdmin} />
          </section>
          <section aria-labelledby="special-days-heading" className="flex flex-col gap-4 lg:order-last">
            <h2 id="special-days-heading" className="text-xl font-bold text-ink">
              Holidays and special hours
            </h2>
            <SpecialDaysForm locationId={location.id} days={specialDays} />
          </section>
          <section aria-labelledby="stations-heading" className="flex flex-col gap-4">
            <h2 id="stations-heading" className="text-xl font-bold text-ink">
              Kitchen stations
            </h2>
            <StationsForm locationId={location.id} setup={setup} />
          </section>
          <section id="tables" aria-labelledby="tables-heading" className="flex scroll-mt-4 flex-col gap-4 lg:order-last">
            <h2 id="tables-heading" className="text-xl font-bold text-ink">
              Tables
            </h2>
            <TablesForm locationId={location.id} tables={tables} />
          </section>
        </div>
      ) : (
        <div className="flex flex-col gap-2 text-ink">
          {address}
          <p>Brands: {brandNames}</p>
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
          {specialDays.length > 0 && (
            <>
              <h2 className="mt-4 text-xl font-bold text-ink">Holidays and special hours</h2>
              <ul>
                {specialDays.map((day) => (
                  <li key={day.date}>
                    {calendarDay(day.date)}: {specialHours(day).toLowerCase()}
                  </li>
                ))}
              </ul>
            </>
          )}
          {delivery.areas.length > 0 && (
            <>
              <h2 className="mt-4 text-xl font-bold text-ink">Delivery{delivery.paused && " (paused)"}</h2>
              <ul>
                {delivery.areas.map((area) => (
                  <li key={area.id}>
                    {area.postcodes.join(", ")}: {termsText(area)}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="text-sm text-ink-muted">Only admins and managers can change this.</p>
        </div>
      )}
    </>
  );
}
