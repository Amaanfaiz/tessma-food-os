import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/components/staff/SignInForm";
import { SplitPage } from "@/components/ui/SplitPage";

export const metadata: Metadata = { title: "Staff sign-in · Tessma Food OS", robots: { index: false } };

export default function SignInPage() {
  return (
    <SplitPage
      badge="Staff"
      badgeHref="/"
      title="Tessma Food OS"
      picture="kitchen-pass.svg"
      points={<p className="text-lg font-semibold">Orders, kitchen and deliveries in one place.</p>}
    >
      <h1 className="text-3xl font-bold text-ink">Staff sign-in</h1>
      <SignInForm />
      <p className="border-t border-border pt-4 text-ink-muted">
        Accounts are created by an admin.{" "}
        <Link href="/" className="font-semibold text-primary-700 underline">
          Back to home
        </Link>
      </p>
    </SplitPage>
  );
}
