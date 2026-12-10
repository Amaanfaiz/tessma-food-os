import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ title, back, children }: { title: string; back?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3">
      {back && (
        <Link href={back.href} className="w-fit font-semibold text-primary-700 underline">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-ink">{title}</h1>
        {children}
      </div>
    </header>
  );
}

/** A link styled as a primary button. */
export function ButtonLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center rounded-md bg-primary-600 px-4 font-semibold text-on-primary hover:bg-primary-700"
    >
      {children}
    </Link>
  );
}
