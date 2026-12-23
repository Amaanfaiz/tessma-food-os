import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/app/staff/actions";
import { StaffNav, StaffNavLinks } from "@/components/staff/StaffNav";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { requireAnyRole } from "@/lib/session";
import { STAFF_ROLES } from "@/lib/staff-roles";

export const metadata: Metadata = { title: "Staff · Tessma Food OS", robots: { index: false } };

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <p className="font-bold text-ink">Tessma Food OS</p>
            <Suspense fallback={<StaffNavLinks links={[]} />}>
              <Navigation />
            </Suspense>
          </div>
          <Suspense fallback={<span className="text-ink-muted">Checking sign-in…</span>}>
            <SignedInAs />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">{children}</main>
    </div>
  );
}

async function Navigation() {
  const { me } = await requireAnyRole();
  return <StaffNav role={me.user.role} />;
}

async function SignedInAs() {
  const { me } = await requireAnyRole();
  const role = STAFF_ROLES[me.user.role];
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm text-ink">
        <span className="font-semibold">{me.user.name}</span> · {me.tenant.name}
      </p>
      <Badge tone={role.tone}>{role.label}</Badge>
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
