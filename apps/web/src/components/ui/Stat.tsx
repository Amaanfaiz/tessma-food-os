import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "./Card";

/** One number that matters, with what it is above it. `href` makes the name a link to the page behind the number. */
export function Stat({ label, value, href, large = false, children }: { label: string; value: string; href?: string; large?: boolean; children?: ReactNode }) {
  return (
    <Card className="@container flex flex-col gap-1">
      {href ? (
        <Link href={href} className="w-fit font-semibold text-primary-700 underline">
          {label}
        </Link>
      ) : (
        <p className="font-semibold text-ink-muted">{label}</p>
      )}
      {/* The large one follows the width of its card, so £17,470.65 is never cut off. */}
      <p className={large ? "text-[clamp(1.5rem,15cqw,3rem)] leading-tight font-bold text-ink" : "text-3xl font-bold text-ink"}>{value}</p>
      {children && <div className="text-sm text-ink-muted">{children}</div>}
    </Card>
  );
}
