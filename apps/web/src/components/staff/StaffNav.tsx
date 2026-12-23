"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";
import type { StaffRole } from "@/lib/api";

type NavLink = { href: string; label: string };
const LINKS: NavLink[] = [
  { href: "/staff", label: "Overview" },
  { href: "/staff/till", label: "Till" },
  { href: "/staff/orders", label: "Orders" },
  { href: "/staff/kitchen", label: "Kitchen" },
  { href: "/staff/brands", label: "Brands" },
  { href: "/staff/locations", label: "Locations" },
];
const ADMIN_LINKS: NavLink[] = [
  { href: "/staff/customers", label: "Customers" },
  { href: "/staff/catering", label: "Catering" },
  { href: "/staff/discounts", label: "Discounts" },
  { href: "/staff/loyalty", label: "Loyalty" },
  { href: "/staff/feedback", label: "Feedback" },
  { href: "/staff/sales", label: "Sales" },
  { href: "/staff/team", label: "Team" },
  { href: "/staff/activity", label: "Activity" },
];
const LINKS_FOR: Record<StaffRole, NavLink[]> = {
  admin: [...LINKS, ...ADMIN_LINKS],
  kitchen: LINKS,
  driver: [{ href: "/staff/deliveries", label: "Deliveries" }],
};

/** Highlights the current section. Reads the URL, so render it inside <Suspense> with StaffNavLinks as fallback. */
export function StaffNav({ role }: { role: StaffRole }) {
  return <StaffNavLinks pathname={usePathname()} links={LINKS_FOR[role]} />;
}

/** Static, for the Suspense fallback: which links someone gets depends on their role, so none are shown until that is known. */
export function StaffNavLinks({ pathname, links }: { pathname?: string; links: NavLink[] }) {
  return (
    <nav aria-label="Staff">
      <ul className="flex min-h-11 flex-wrap gap-1">
        {links.map(({ href, label }) => {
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
