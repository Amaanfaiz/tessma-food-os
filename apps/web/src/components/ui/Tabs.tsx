import Link from "next/link";
import { cx } from "./cx";

/** Links that switch between lists on one page. `label` names them for screen readers. */
export function Tabs({ label, tabs }: { label: string; tabs: { href: string; label: string; current: boolean }[] }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.current ? "page" : undefined}
              className={cx(
                "inline-flex min-h-11 items-center rounded-md border px-4 font-semibold",
                t.current ? "border-primary-600 bg-primary-50 text-primary-700" : "border-border-strong bg-surface text-ink hover:bg-canvas",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
