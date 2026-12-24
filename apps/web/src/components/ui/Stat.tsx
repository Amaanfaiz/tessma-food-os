import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "./Card";

/** One number that matters, with what it is above it. `href` makes the name a link to the page behind the number. */
export function Stat({ label, value, href, large = false, children }: { label: string; value: string; href?: string; large?: boolean; children?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-1">
      {href ? (
        <Link href={href} className="w-fit font-semibold text-primary-700 underline">
          {label}
        </Link>
      ) : (
        <p className="font-semibold text-ink-muted">{label}</p>
      )}
      <p className={large ? "text-5xl font-bold text-ink" : "text-3xl font-bold text-ink"}>{value}</p>
      {children && <div className="text-sm text-ink-muted">{children}</div>}
    </Card>
  );
}
