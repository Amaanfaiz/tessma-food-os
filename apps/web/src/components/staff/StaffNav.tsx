"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";

const LINKS = [
  { href: "/staff", label: "Overview" },
  { href: "/staff/orders", label: "Orders" },
  { href: "/staff/kitchen", label: "Kitchen" },
  { href: "/staff/brands", label: "Brands" },
  { href: "/staff/locations", label: "Locations" },
] as const;
const ADMIN_LINKS = [
  { href: "/staff/catering", label: "Catering" },
  { href: "/staff/discounts", label: "Discounts" },
  { href: "/staff/loyalty", label: "Loyalty" },
  { href: "/staff/feedback", label: "Feedback" },
  { href: "/staff/sales", label: "Sales" },
  { href: "/staff/team", label: "Team" },
  { href: "/staff/activity", label: "Activity" },
] as const;

/** Highlights the current section. Reads the URL, so render it inside <Suspense> with StaffNavLinks as fallback. */
export function StaffNav({ isAdmin }: { isAdmin: boolean }) {
  return <StaffNavLinks pathname={usePathname()} isAdmin={isAdmin} />;
}

/** The same links without a current page (static, for the Suspense fallback). */
export function StaffNavLinks({ pathname, isAdmin = false }: { pathname?: string; isAdmin?: boolean }) {
  return (
    <nav aria-label="Staff">
      <ul className="flex flex-wrap gap-1">
        {[...LINKS, ...(isAdmin ? ADMIN_LINKS : [])].map(({ href, label }) => {
          const current = pathname !== undefined && (href === "/staff" ? pathname === href : pathname.startsWith(href));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "inline-flex min-h-11 items-center rounded-md px-3 font-semibold",
                  current ? "bg-primary-50 text-primary-700" : "text-ink hover:bg-canvas",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
