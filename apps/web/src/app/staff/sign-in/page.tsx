import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/components/staff/SignInForm";

export const metadata: Metadata = { title: "Staff sign-in · Tessma Food OS", robots: { index: false } };

export default function SignInPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-card sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary-700">Tessma Food OS</p>
        <h1 className="mb-6 mt-1 text-2xl font-bold text-ink">Staff sign-in</h1>
        <SignInForm />
        <p className="mt-6 text-sm text-ink-muted">
          Accounts are created by an admin. <Link href="/" className="font-semibold text-primary-700 underline">Back to home</Link>
        </p>
      </div>
    </main>
  );
}
