import { calendarDay } from "./collection-text";
import { formatPence } from "./money";

/** One kitchen's dishes: sold out there, and its own prices (ADR 0044), as the API returns them. */
export type KitchenDish = {
  id: string;
  name: string;
  photo: string | null;
  /** What customers pay here now. */
  pricePence: number;
  brandPricePence: number;
  soldOut: boolean;
  /** An admin took it off in every kitchen. */
  soldOutEverywhere: boolean;
  next: { pricePence: number; startsOn: string } | null;
  /** Waits for an admin. A price of null = the brand's again. */
  asked: { pricePence: number | null; by: string } | null;
  declined: { pricePence: number | null } | null;
};
export type KitchenDishes = {
  kitchen: { id: string; name: string };
  brands: { id: string; name: string }[];
  brandId: string | null;
  categories: { id: string; name: string; dishes: KitchenDish[] }[];
};
export type PriceRequest = {
  id: string;
  dish: string;
  brand: string;
  kitchen: { id: string; name: string };
  nowPence: number;
  brandPricePence: number;
  pricePence: number | null;
  by: string;
  at: string;
  startsOn: string;
};

/** "£10.50", or "the brand’s price, £9.00" */
export const wantedPrice = (pricePence: number | null, brandPricePence: number) => (pricePence === null ? `the brand’s price, ${formatPence(brandPricePence)}` : formatPence(pricePence));

/** What is going on with a dish's price, in one line; null when nothing is. */
export function priceNews({ next, asked, declined, brandPricePence }: KitchenDish): { label: string; tone: "info" | "warning"; text: string } | null {
  const coming = next ? `${formatPence(next.pricePence)} from ${calendarDay(next.startsOn)}` : null;
  if (asked) return { label: "Waiting for an admin", tone: "info", text: `${asked.by} asked for ${wantedPrice(asked.pricePence, brandPricePence)}.${coming ? ` Already agreed: ${coming}.` : ""}` };
  if (declined) return { label: "Not approved", tone: "warning", text: `An admin said no to ${wantedPrice(declined.pricePence, brandPricePence)}.${coming ? ` Still coming: ${coming}.` : ""}` };
  return coming ? { label: "New price", tone: "info", text: `${coming}.` } : null;
}
