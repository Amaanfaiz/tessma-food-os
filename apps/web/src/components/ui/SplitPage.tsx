import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "./Card";
import { Icon, type IconName } from "./Icon";
import { cx } from "./cx";

export type Point = { icon: IconName; text: string };

/**
 * A page for getting in: a teal panel with a drawing, and one card with a form. Side by side on a computer or a
 * tablet on its side; on a phone the panel is a short strip, so the form needs no scrolling.
 * The card holds the page's h1: the panel is only decoration.
 */
export function SplitPage({
  badge,
  badgeHref,
  title,
  picture,
  points,
  children,
  after,
}: {
  badge: string;
  badgeHref: string;
  title: string;
  /** A file in public/pictures, 560 x 440. */
  picture: string;
  /** Under the title, on wide screens only. */
  points?: ReactNode;
  children: ReactNode;
  /** Small print under the card. */
  after?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col bg-canvas lg:grid lg:grid-cols-2">
      <div className="flex items-center justify-between gap-4 bg-primary-600 px-4 py-4 text-on-primary sm:px-8 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:gap-6 lg:p-8 xl:px-12">
        <div className="flex min-w-0 flex-col items-start gap-1 lg:gap-5">
          <Link
            href={badgeHref}
            className="inline-flex min-h-8 items-center rounded-full bg-primary-700 px-3 text-sm font-semibold hover:underline focus-visible:outline-on-primary lg:min-h-9 lg:px-4 lg:text-base"
          >
            {badge}
          </Link>
          <p className="text-balance font-heading text-2xl font-bold leading-tight sm:text-3xl lg:text-5xl lg:leading-none xl:text-6xl xl:leading-none 2xl:text-7xl 2xl:leading-none">{title}</p>
          {points && <div className="hidden lg:block">{points}</div>}
        </div>
        <div className="w-32 shrink-0 sm:w-44 lg:min-h-0 lg:w-full lg:flex-1">
          <Image src={`/pictures/${picture}`} alt="" width={560} height={440} unoptimized preload className="h-full w-full object-contain object-bottom" />
        </div>
      </div>
      <main className="flex flex-1 flex-col items-center px-4 py-6 lg:justify-center lg:py-10">
        <Card className="flex w-full max-w-md flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">{children}</Card>
        {after && <div className="mt-4 max-w-md text-center text-sm text-ink-muted">{after}</div>}
      </main>
    </div>
  );
}

export function PointList({ points, className }: { points: Point[]; className?: string }) {
  return (
    <ul className={cx("flex flex-col gap-2 text-lg font-semibold", className)}>
      {points.map(({ icon, text }) => (
        <li key={text} className="flex items-center gap-4">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700">
            <Icon name={icon} />
          </span>
          {text}
        </li>
      ))}
    </ul>
  );
}
