import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/app/staff/actions";
import { MenuNav, RowNav, SideNav } from "@/components/staff/StaffNav";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { requireAnyRole } from "@/lib/session";
import { GROUPS, ROW_LINKS } from "@/lib/staff-nav";
import { STAFF_ROLES } from "@/lib/staff-roles";

export const metadata: Metadata = { title: "Staff · Tessma Food OS", robots: { index: false } };

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <header className="relative border-b border-border bg-surface">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 xl:px-6">
          <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
            <p className="font-bold text-ink">Tessma Food OS</p>
            <Suspense>
              <Navigation />
            </Suspense>
          </div>
          <Suspense fallback={<span className="text-ink-muted">Checking sign-in…</span>}>
            <SignedInAs />
          </Suspense>
        </div>
      </header>
      <div className="flex flex-1">
        <Suspense>
          <Sidebar />
        </Suspense>
        {/* min-w-0: a wide table scrolls inside the page instead of stretching it. */}
        <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

/** Which links someone gets depends on their role, so none are shown until that is known. */
async function Navigation() {
  const { role } = (await requireAnyRole()).me.user;
  return role === "admin" || role === "manager" ? <MenuNav groups={GROUPS[role]} /> : <RowNav links={ROW_LINKS[role]} />;
}

async function Sidebar() {
  const { role } = (await requireAnyRole()).me.user;
  return role === "admin" || role === "manager" ? <SideNav groups={GROUPS[role]} /> : null;
}

async function SignedInAs() {
  const { me } = await requireAnyRole();
  const role = STAFF_ROLES[me.user.role];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="text-sm text-ink">
        <span className="font-semibold">{me.user.name}</span>
        <span className="hidden sm:inline"> · {me.tenant.name}</span>
      </p>
      <span className="hidden sm:inline">
        <Badge tone={role.tone}>{role.label}</Badge>
      </span>
      <Link href="/staff/password" className="text-sm font-semibold text-primary-700 underline">
        Change password
      </Link>
      <form action={signOutAction}>
        <Button type="submit" variant="secondary">
          Sign out
        </Button>
      </form>
    </div>
  );
}
