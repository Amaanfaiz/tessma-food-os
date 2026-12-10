import { Suspense } from "react";
import { LocationForm } from "@/components/staff/LocationForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Company } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function NewLocationPage() {
  return (
    <>
      <PageHeader title="New location" back={{ href: "/staff/locations", label: "Locations" }} />
      <Suspense fallback={<LoadingState label="Loading form…" rows={4} />}>
        <NewLocation />
      </Suspense>
    </>
  );
}

async function NewLocation() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can create locations." />;
  const companies = unwrap(await staffGet<Company[]>("/v1/companies"));
  return <LocationForm companies={companies} />;
}
