import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location, StaffAccount } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { STAFF_ROLES } from "@/lib/staff-roles";

export default function TeamPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading the team…" />}>
      <Team />
    </Suspense>
  );
}

/** Never empty: whoever sees it is on it. */
async function Team() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see the team." />;
  const [staff, locations] = await Promise.all([staffGet<StaffAccount[]>("/v1/staff"), staffGet<Location[]>("/v1/locations")]);
  const kitchenName = new Map(unwrap(locations).map((l) => [l.id, l.name]));
  return (
    <>
      <PageHeader title="Team">
        <ButtonLink href="/staff/team/new">Add someone</ButtonLink>
      </PageHeader>
      <ul className="flex flex-col gap-3">
        {unwrap(staff).map((s) => (
          <li key={s.id}>
            <Card className="flex flex-col gap-1 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/staff/team/${s.id}`} className="text-lg font-semibold text-ink underline-offset-4 hover:underline">
                  {s.name}
                  {s.id === me.user.id && " (you)"}
                </Link>
                <span className="flex flex-wrap gap-2">
                  {!s.isActive && <Badge tone="warning">Switched off</Badge>}
                  {s.isActive && s.mustChangePassword && <Badge tone="warning">Temporary password</Badge>}
                  <Badge tone={STAFF_ROLES[s.role].tone}>{STAFF_ROLES[s.role].label}</Badge>
                </span>
              </div>
              <p className="break-words text-ink-muted">{s.email}</p>
              <p className="text-sm text-ink">
                {s.role === "admin" ? "All kitchens" : s.locationIds.map((id) => kitchenName.get(id) ?? "Unknown").join(", ") || "No kitchen"}
              </p>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
