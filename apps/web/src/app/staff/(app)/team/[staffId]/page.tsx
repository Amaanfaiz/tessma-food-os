import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { EditStaffForm, ResetPasswordForm } from "@/components/staff/TeamForms";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location, StaffAccount } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";

export default function StaffMemberPage({ params }: PageProps<"/staff/team/[staffId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading account…" rows={4} />}>
      <StaffMember params={params} />
    </Suspense>
  );
}

async function StaffMember({ params }: { params: Promise<{ staffId: string }> }) {
  const { staffId } = await params;
  const { me } = await requireStaff();
  if (!runsKitchens(me.user.role)) return <ErrorState title="Only admins and managers can see the team." />;
  const [result, locations] = await Promise.all([
    staffGet<StaffAccount>(`/v1/staff/${encodeURIComponent(staffId)}`),
    staffGet<Location[]>("/v1/locations"),
  ]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const staff = unwrap(result);
  const kitchens = unwrap(locations).map(({ id, name }) => ({ id, name }));
  const isSelf = staff.id === me.user.id;
  const isAdmin = me.user.role === "admin";
  if (!staff.canChange) {
    return (
      <>
        <PageHeader title={staff.name} back={{ href: "/staff/team", label: "Team" }} />
        <p className="break-words text-ink-muted">{staff.email}</p>
        <p className="text-ink">{staff.name} also works in another kitchen, so only an admin can change this account.</p>
      </>
    );
  }
  return (
    <>
      <PageHeader title={staff.name} back={{ href: "/staff/team", label: "Team" }} />
      <p className="break-words text-ink-muted">{staff.email}</p>
      {isAdmin && (
        <Link href={`/staff/activity?area=all&person=${staff.id}`} className="inline-flex min-h-11 w-fit items-center font-semibold text-primary-700 underline">
          See what {isSelf ? "you" : "they"} changed
        </Link>
      )}
      <EditStaffForm isAdmin={isAdmin} staff={staff} kitchens={kitchens} isSelf={isSelf} />
      <section aria-labelledby="password-heading" className="mt-4 flex flex-col gap-4">
        <h2 id="password-heading" className="text-xl font-bold text-ink">
          Password
        </h2>
        {isSelf ? (
          <Link href="/staff/password" className="w-fit font-semibold text-primary-700 underline">
            Change your password
          </Link>
        ) : (
          <ResetPasswordForm staffId={staff.id} name={staff.name} />
        )}
      </section>
    </>
  );
}
