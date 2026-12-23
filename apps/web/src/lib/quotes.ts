import type { EventType } from "./catering";
import { parsePounds, penceToInput } from "./money";

/** Catering packages and quotes (ADR 0024). The API adds everything up; this side only shows it. */
export const ITEM_KINDS = { package: "Package, per guest", per_guest: "Extra, per guest", fixed: "Extra, one price" } as const;
export type ItemKind = keyof typeof ITEM_KINDS;
export type CateringItem = { id: string; kind: ItemKind; name: string; description: string; pricePence: number; minGuests: number; isActive: boolean };
export type QuoteSettings = { depositPercent: number; validDays: number; vatRateBps: number };
export type CateringMenu = { items: CateringItem[]; settings: QuoteSettings };

export type QuoteLine = { kind: ItemKind; name: string; description: string; unitPricePence: number; quantity: number; linePence: number };
export type QuotePrice = {
  guests: number;
  lines: QuoteLine[];
  perGuestPence: number;
  totalPence: number;
  vatRateBps: number;
  vatPence: number;
  depositPercent: number;
  depositPence: number;
  balancePence: number;
};
export type QuoteState = "open" | "accepted" | "declined" | "expired" | "replaced" | "closed";
export const QUOTE_STATE = {
  open: { label: "Waiting for an answer", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
  expired: { label: "Expired", tone: "warning" },
  replaced: { label: "Replaced", tone: "neutral" },
  closed: { label: "Closed", tone: "neutral" },
} as const satisfies Record<QuoteState, { label: string; tone: string }>;
export type Quote = QuotePrice & {
  id: string;
  version: number;
  state: QuoteState;
  message: string;
  validUntil: string;
  createdAt: string;
  by: string;
  answeredAt: string | null;
  token: string;
};
export type PublicQuote = {
  state: QuoteState;
  business: string;
  reference: string;
  quote: (QuotePrice & { version: number; eventType: EventType; eventDate: string; venue: string; message: string; validUntil: string }) | null;
};

export type QuoteChoice = { guests: string; packageId: string; extraIds: string[] };
const whole = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : 0);
/** As the API wants it. What can't be read becomes 0, which the API answers with the right message. */
export const toChoice = ({ guests, packageId, extraIds }: QuoteChoice) => ({ guests: whole(guests), packageId, extraIds });

/** What the form starts with: the last quote again, or the enquiry's guests with the first package that suits them. */
export function firstChoice(items: CateringItem[], enquiryGuests: number, last?: Pick<Quote, "guests" | "lines">): QuoteChoice {
  const on = items.filter((i) => i.isActive);
  const guests = last?.guests ?? enquiryGuests;
  const inLast = (i: CateringItem) => last?.lines.some((l) => l.kind === i.kind && l.name === i.name) ?? false;
  const packages = on.filter((i) => i.kind === "package");
  const food = packages.find(inLast) ?? packages.find((i) => i.minGuests <= guests) ?? packages[0];
  return { guests: String(guests), packageId: food?.id ?? "", extraIds: on.filter((i) => i.kind !== "package" && inLast(i)).map((i) => i.id) };
}

export const ITEM_FIELDS = ["kind", "name", "description", "price", "minGuests"] as const;
export type ItemForm = Record<(typeof ITEM_FIELDS)[number], string>;
export const toItemForm = (i: CateringItem): ItemForm => ({ kind: i.kind, name: i.name, description: i.description, price: penceToInput(i.pricePence), minGuests: String(i.minGuests) });
export const fromItemForm = ({ kind, name, description, price, minGuests }: ItemForm) => ({
  name,
  description,
  pricePence: parsePounds(price) ?? 0,
  minGuests: kind === "package" ? whole(minGuests) : 1,
});

export const SETTINGS_FIELDS = ["depositPercent", "validDays", "vatPercent"] as const;
export type SettingsForm = Record<(typeof SETTINGS_FIELDS)[number], string>;
const percent = (text: string) => text.replace(/\s*%$/, "");
export const toSettingsForm = (s: QuoteSettings): SettingsForm => ({ depositPercent: String(s.depositPercent), validDays: String(s.validDays), vatPercent: String(s.vatRateBps / 100) });
export const fromSettingsForm = (f: SettingsForm) => ({
  depositPercent: /^\d{1,3}$/.test(percent(f.depositPercent)) ? Number(percent(f.depositPercent)) : -1,
  validDays: whole(f.validDays),
  // Hundredths of a percent, read like pounds and pence: no floating-point sums.
  vatRateBps: parsePounds(percent(f.vatPercent)) ?? -1,
});
