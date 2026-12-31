import { Suspense } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { NewStaffForm } from "@/components/staff/TeamForms";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { requireStaff } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";
import { teamKitchens } from "@/lib/team-kitchens";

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
  if (!runsKitchens(me.user.role)) return <ErrorState title="Only admins and managers can add staff." />;
  return <NewStaffForm isAdmin={me.user.role === "admin"} kitchens={await teamKitchens()} />;
}
