import type { StaffRole } from "./api";

export type NavLink = { href: string; label: string };
/** `title: null` = the links stand on their own. */
export type NavGroup = { title: string | null; links: NavLink[] };

const OVERVIEW = { href: "/staff", label: "Overview" };
const DAILY = [
  { href: "/staff/orders", label: "Orders" },
  { href: "/staff/kitchen", label: "Kitchen" },
  { href: "/staff/till", label: "Till" },
  { href: "/staff/tables", label: "Tables" },
];
const DISHES = { href: "/staff/dishes", label: "Sold out and prices" };
const KITCHENS = [
  { href: "/staff/brands", label: "Brands" },
  { href: "/staff/locations", label: "Locations" },
];

/** Many links, so in groups. The first one has no title. */
export const ADMIN_GROUPS: NavGroup[] = [
  { title: null, links: [OVERVIEW] },
  { title: "Every day", links: DAILY },
  { title: "Menus and kitchens", links: [...KITCHENS, DISHES] },
  {
    title: "Customers and offers",
    links: [
      { href: "/staff/customers", label: "Customers" },
      { href: "/staff/feedback", label: "Feedback" },
      { href: "/staff/catering", label: "Catering" },
      { href: "/staff/discounts", label: "Discounts" },
      { href: "/staff/loyalty", label: "Loyalty" },
      { href: "/staff/marketing", label: "Marketing" },
    ],
  },
  {
    title: "Business",
    links: [
      { href: "/staff/sales", label: "Sales" },
      { href: "/staff/team", label: "Team" },
      { href: "/staff/activity", label: "Activity" },
    ],
  },
];
/** The pages of a manager's own kitchens (ADR 0043). */
const MANAGER_GROUPS: NavGroup[] = [
  { title: null, links: [OVERVIEW] },
  { title: "Every day", links: DAILY },
  {
    title: "Your kitchen",
    links: [
      DISHES,
      { href: "/staff/locations", label: "Hours and settings" },
      { href: "/staff/brands", label: "Menus" },
      { href: "/staff/team", label: "Team" },
    ],
  },
  {
    title: "How it goes",
    links: [
      { href: "/staff/sales", label: "Sales" },
      { href: "/staff/feedback", label: "Feedback" },
    ],
  },
];
/** Roles with too many pages for one row. */
export const GROUPS = { admin: ADMIN_GROUPS, manager: MANAGER_GROUPS };

/** Few enough for one row. */
export const ROW_LINKS: Record<Exclude<StaffRole, keyof typeof GROUPS>, NavLink[]> = {
  kitchen: [OVERVIEW, ...DAILY, ...KITCHENS],
  brand_manager: [
    { href: "/staff/dishes", label: "Sold out" },
    { href: "/staff/sales", label: "Sales" },
  ],
  driver: [{ href: "/staff/deliveries", label: "Deliveries" }],
};

/** Is this link the section we are in? */
export const isCurrent = (href: string, pathname: string) => pathname === href || (href !== "/staff" && pathname.startsWith(`${href}/`));
