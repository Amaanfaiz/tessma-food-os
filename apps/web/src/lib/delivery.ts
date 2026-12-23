import { formatPence, parsePounds, penceToInput } from "./money";
import type { Arrival, DeliveryAnswer, DeliveryQuote } from "./storefront-types";

export type DeliveryAreaInput = {
  name: string;
  /** "WA14" or, for a part of it, "WA14 1". */
  postcodes: string[];
  feePence: number;
  minOrderPence: number;
  minMinutes: number;
  maxMinutes: number;
};
export type DeliveryArea = DeliveryAreaInput & { id: string };
export type DeliverySettings = { paused: boolean; areas: DeliveryArea[] };

/** The form's text fields, named like the API's, so its messages land next to them. */
export const AREA_FIELDS = ["name", "postcodes", "feePence", "minOrderPence", "minMinutes", "maxMinutes"] as const;
export type AreaForm = Record<(typeof AREA_FIELDS)[number], string>;

export const toAreaForm = (a: DeliveryArea): AreaForm => ({
  name: a.name,
  postcodes: a.postcodes.join(", "),
  feePence: penceToInput(a.feePence),
  minOrderPence: penceToInput(a.minOrderPence),
  minMinutes: String(a.minMinutes),
  maxMinutes: String(a.maxMinutes),
});

/** What can't be read becomes a number the API refuses, never 0: that would deliver for free. */
const whole = (text: string) => (/^\d{1,4}$/.test(text) ? Number(text) : -1);
export const toAreaInput = (f: AreaForm): DeliveryAreaInput => ({
  name: f.name,
  postcodes: f.postcodes.split(/[,;\n]/).map((c) => c.trim()).filter(Boolean),
  feePence: parsePounds(f.feePence) ?? -1,
  minOrderPence: parsePounds(f.minOrderPence) ?? -1,
  minMinutes: whole(f.minMinutes),
  maxMinutes: whole(f.maxMinutes),
});

type Terms = Pick<DeliveryAreaInput, "feePence" | "minOrderPence" | "minMinutes" | "maxMinutes">;
export const feeText = ({ feePence }: Pick<Terms, "feePence">) => (feePence === 0 ? "Free delivery" : `${formatPence(feePence)} delivery`);
export const timeText = ({ minMinutes, maxMinutes }: Pick<Terms, "minMinutes" | "maxMinutes">) =>
  minMinutes === maxMinutes ? `about ${minMinutes} minutes` : `${minMinutes}–${maxMinutes} minutes`;
/** "£1.99 delivery · from £12.00 · 30–45 minutes" */
export const termsText = (t: Terms) => [feeText(t), t.minOrderPence > 0 && `from ${formatPence(t.minOrderPence)}`, timeText(t)].filter(Boolean).join(" · ");

/** Looks like a whole UK postcode, so it is worth asking the server about it. */
export const isWholePostcode = (text: string) => /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(tidy(text));
/** The same postcode however it is typed. */
export const tidy = (text: string) => text.toUpperCase().replace(/\s/g, "");

/** When a delivery arrives if the kitchen has it ready at `readyAt`. An estimate to show: the server decides. */
export function arrivalAfter(readyAt: string, { travelMinutes, windowMinutes }: DeliveryQuote): Arrival {
  const from = Date.parse(readyAt) + travelMinutes * 60_000;
  return { from: new Date(from).toISOString(), until: new Date(from + windowMinutes * 60_000).toISOString() };
}

/** What to tell a customer about their postcode. */
export function answerText(a: DeliveryAnswer): { title: string; text: string } {
  if (a.delivers) {
    const minimum = a.minOrderPence > 0 ? ` for orders from ${formatPence(a.minOrderPence)}` : "";
    return { title: `Yes, we deliver to ${a.postcode}`, text: `${feeText(a)}${minimum}. It takes ${timeText(a)}.` };
  }
  if (a.reason === "paused") return { title: "Delivery is paused right now", text: `We normally deliver to ${a.postcode}. You can still collect your order.` };
  return { title: `Sorry, we don’t deliver to ${a.postcode}`, text: "You can still collect your order from the kitchen." };
}
