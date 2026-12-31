import { calendarDay } from "./collection-text";
import { formatPence, parsePounds, penceToInput } from "./money";

export type DiscountKind = "percent" | "amount";
export type Discount = {
  id: string;
  code: string;
  kind: DiscountKind;
  /** Whole percent, or pence. */
  value: number;
  minSpendPence: number;
  /** Calendar dates, YYYY-MM-DD, both included. */
  firstDay: string;
  lastDay: string | null;
  maxUses: number | null;
  /** By the kitchen's clock, when ordering. null = all day. */
  hours: { from: string; until: string } | null;
  /** Empty = every kitchen. */
  locationIds: string[];
  locationNames: string[];
  isActive: boolean;
  status: "active" | "off" | "scheduled" | "ended" | "used_up";
  timesUsed: number;
  givenPence: number;
};

export const DISCOUNT_STATUS = {
  active: { label: "Running", tone: "success" },
  off: { label: "Switched off", tone: "neutral" },
  scheduled: { label: "Starts later", tone: "info" },
  ended: { label: "Ended", tone: "neutral" },
  used_up: { label: "Used up", tone: "warning" },
} as const;

/** "10% off", "£5.00 off orders from £20.00" */
export function offer({ kind, value, minSpendPence }: Pick<Discount, "kind" | "value" | "minSpendPence">): string {
  return `${kind === "percent" ? `${value}%` : formatPence(value)} off${minSpendPence > 0 ? ` orders from ${formatPence(minSpendPence)}` : ""}`;
}

export const period = ({ firstDay, lastDay }: Pick<Discount, "firstDay" | "lastDay">) =>
  lastDay ? `${calendarDay(firstDay)} to ${calendarDay(lastDay)}` : `From ${calendarDay(firstDay)}, no end date`;

/** "Only at Altrincham Kitchen, 17:00 to 21:00", or null when it works everywhere, all day. */
export function whereAndWhen({ hours, locationNames }: Pick<Discount, "hours" | "locationNames">): string | null {
  const parts = [locationNames.length > 0 && `Only at ${locationNames.join(", ")}`, hours && `${locationNames.length > 0 ? "" : "Only "}${hours.from} to ${hours.until}`];
  return parts.filter(Boolean).join(", ") || null;
}

/** The form's text fields. `locationIds`: with commas between them. */
export const DISCOUNT_FIELDS = ["code", "kind", "value", "minSpend", "firstDay", "lastDay", "maxUses", "from", "until", "locationIds"] as const;
export type DiscountForm = Record<(typeof DISCOUNT_FIELDS)[number], string>;

export const toForm = (d: Discount): DiscountForm => ({
  code: d.code,
  kind: d.kind,
  value: d.kind === "percent" ? String(d.value) : penceToInput(d.value),
  minSpend: d.minSpendPence === 0 ? "" : penceToInput(d.minSpendPence),
  firstDay: d.firstDay,
  lastDay: d.lastDay ?? "",
  maxUses: d.maxUses === null ? "" : String(d.maxUses),
  from: d.hours?.from ?? "",
  until: d.hours?.until ?? "",
  locationIds: d.locationIds.join(","),
});

const whole = (text: string) => (/^\d{1,6}$/.test(text) ? Number(text) : 0);
/** As the API wants it. What can't be read becomes a number the API refuses, never "no limit". */
export const toSettings = (f: DiscountForm, isActive: boolean) => ({
  kind: f.kind,
  value: f.kind === "percent" ? whole(f.value.replace(/\s*%$/, "")) : (parsePounds(f.value) ?? 0),
  minSpendPence: f.minSpend === "" ? 0 : (parsePounds(f.minSpend) ?? -1),
  firstDay: f.firstDay,
  lastDay: f.lastDay === "" ? null : f.lastDay,
  maxUses: f.maxUses === "" ? null : whole(f.maxUses),
  hours: f.from === "" && f.until === "" ? null : { from: f.from, until: f.until },
  locationIds: f.locationIds === "" ? [] : f.locationIds.split(","),
  isActive,
});
