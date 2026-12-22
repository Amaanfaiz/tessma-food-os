import { Suspense } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { NewStaffForm } from "@/components/staff/TeamForms";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function NewStaffPage() {
  return (
    <>
      <PageHeader title="Add someone" back={{ href: "/staff/team", label: "Team" }} />
      <Suspense fallback={<LoadingState label="Loading form…" rows={4} />}>
        <NewStaff />
      </Suspense>
    </>
  );
}

async function NewStaff() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can add staff." />;
  const locations = unwrap(await staffGet<Location[]>("/v1/locations"));
  return <NewStaffForm kitchens={locations.map(({ id, name }) => ({ id, name }))} />;
}
