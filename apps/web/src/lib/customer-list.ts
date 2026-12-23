import type { OrderStatus } from "./storefront-types";

/** The staff view of customers with an account (ADR 0023). Admins only. */
export type CustomerSummary = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  joinedAt: string;
  /** Paid and not cancelled. */
  orders: number;
  spentPence: number;
  lastOrderAt: string | null;
  offers: { email: boolean; sms: boolean };
};
export type GroupRules = { regularOrders: number; regularDays: number; newDays: number; awayDays: number };
export type CustomerPage = { customers: CustomerSummary[]; nextCursor: string | null; rules: GroupRules };
export type OfferChannel = "email" | "sms";
export type Consent = { channel: OfferChannel; granted: boolean; wording: string; source: "sign_up" | "account" | "staff"; by: string | null; at: string };
export type CustomerDetail = CustomerSummary & {
  favouriteBrand: string | null;
  /** null = no loyalty programme. */
  points: number | null;
  recentOrders: { id: string; reference: string; status: OrderStatus; isDelivery: boolean; createdAt: string; locationName: string; brandNames: string[]; totalPence: number }[];
  consents: Consent[];
};

export const VIEWS = [
  { key: "all", label: "Everyone", about: () => "Everyone with an account, newest first. Orders made without an account aren’t here." },
  { key: "regular", label: "Regulars", about: (r: GroupRules) => `${r.regularOrders} or more orders in the last ${r.regularDays} days.` },
  { key: "new", label: "New", about: (r: GroupRules) => `Made their account in the last ${r.newDays} days.` },
  { key: "away", label: "Not seen lately", about: (r: GroupRules) => `Ordered before, but not in the last ${r.awayDays} days.` },
  { key: "email", label: "Email offers", about: () => "Said yes to offers by email." },
  { key: "sms", label: "Text offers", about: () => "Said yes to offers by text, and gave a phone number." },
] as const;
export type ViewKey = (typeof VIEWS)[number]["key"];

export const CHANNELS: Record<OfferChannel, string> = { email: "Email", sms: "Text" };

export const offersText = ({ email, sms }: CustomerSummary["offers"]) => [email && "Email", sms && "Text"].filter(Boolean).join(" and ") || "No";

/** "Said yes to email offers when signing up" */
export function consentText({ channel, granted, source, by }: Consent): string {
  const offers = `${channel === "email" ? "email" : "text"} offers`;
  if (source === "staff") return `${by ?? "Staff"} stopped ${offers} for them`;
  return `Said ${granted ? "yes" : "no"} to ${offers} ${source === "sign_up" ? "when signing up" : "in their account"}`;
}

/** "3 Dec 2026": with the year, because it can be long ago. */
export const dateText = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
export const dateTimeText = (iso: string, timeZone: string) =>
  `${dateText(iso, timeZone)}, ${new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso))}`;
