import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOutAction } from "@/app/staff/actions";
import { ChangePasswordForm } from "@/components/staff/TeamForms";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/ui/states";
import { requireSignedIn } from "@/lib/session";

export const metadata: Metadata = { title: "Change password · Tessma Food OS", robots: { index: false } };

/** Outside the staff layout: someone with a temporary password can't open anything else yet. */
export default function PasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-card sm:p-8">
        <Suspense fallback={<LoadingState label="Loading…" rows={3} />}>
          <ChangePassword />
        </Suspense>
      </div>
    </main>
  );
}

async function ChangePassword() {
  const { me } = await requireSignedIn();
  const first = me.user.mustChangePassword;
  return (
    <>
      <p className="text-sm font-semibold text-ink-muted">{me.user.email}</p>
      <h1 className="mb-2 mt-1 text-2xl font-bold text-ink">{first ? "Choose your own password" : "Change password"}</h1>
      <p className="mb-6 text-ink-muted">
        {first ? "You signed in with a temporary password. Replace it to continue." : "You’ll be signed out on your other devices."}
      </p>
      <ChangePasswordForm />
      {first ? (
        <form action={signOutAction} className="mt-4">
          <Button type="submit" variant="ghost" fullWidth>
            Sign out
          </Button>
        </form>
      ) : (
        <Link href="/staff" className="mt-6 inline-block font-semibold text-primary-700 underline">
          Back
        </Link>
      )}
    </>
  );
}
