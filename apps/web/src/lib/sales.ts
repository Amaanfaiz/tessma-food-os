import { formatPence } from "./money";

type Totals = { orders: number; salesPence: number; vatPence: number; discountPence: number; deliveryPence: number };
/** GET /v1/reports/sales: paid orders on the day they were placed, VAT included. */
export type SalesReport = {
  from: string;
  to: string;
  totals: Totals;
  previous: Totals;
  days: SalesDay[];
  brands: { id: string; name: string; orders: number; salesPence: number }[];
  locations: { id: string; name: string; orders: number; salesPence: number }[];
  products: { id: string; name: string; brandName: string; quantity: number; salesPence: number }[];
};
export type SalesDay = { date: string; orders: number; salesPence: number };

/** `before`: the period it is compared with, in words. */
export const PERIODS = [
  { days: 1, label: "Today", before: "the same day last week" },
  { days: 7, label: "7 days", before: "the 7 days before" },
  { days: 28, label: "4 weeks", before: "the 4 weeks before" },
  { days: 91, label: "13 weeks", before: "the 13 weeks before" },
] as const;

const day = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(new Date(`${date}T00:00:00Z`)).replace(",", "");

/** "1 order", "12 orders" */
export const orderCount = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "order" : "orders"}`;

/** "+12% on the 7 days before", or words when a percentage would mean nothing. */
export function change(now: number, before: number, period: string): string {
  if (before === 0) return "Nothing to compare with yet";
  const percent = Math.round(((now - before) / before) * 100);
  if (percent === 0) return `About the same as ${period}`;
  return `${percent > 0 ? "+" : "−"}${Math.abs(percent).toLocaleString("en-GB")}% on ${period}`;
}

/** A column of the chart: a day, or a week when there are too many days to tell apart. */
export type Column = SalesDay & { label: string; name: string };

export function columns(days: SalesDay[]): Column[] {
  if (days.length <= 28) {
    return days.map((d) => ({
      ...d,
      label: day(d.date, days.length <= 7 ? { weekday: "short" } : { day: "numeric", month: "short" }),
      name: day(d.date, { weekday: "long", day: "numeric", month: "long" }),
    }));
  }
  const weeks: Column[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const week = days.slice(i, i + 7);
    const label = day(week[0].date, { day: "numeric", month: "short" });
    weeks.push({
      date: week[0].date,
      orders: week.reduce((n, d) => n + d.orders, 0),
      salesPence: week.reduce((n, d) => n + d.salesPence, 0),
      label,
      name: `${label} to ${day(week[week.length - 1].date, { day: "numeric", month: "short" })}`,
    });
  }
  return weeks;
}

/** The top of the chart: the next 10, 20, 50, 100… pounds, so the halfway line is a whole number too. */
export function axisTop(maxPence: number): number {
  for (let ten = 1000; ; ten *= 10) for (const step of [1, 2, 5]) if (step * ten >= maxPence) return step * ten;
}

/** "£50", or "£20K" on an axis that reaches 10,000. */
export function axisPounds(pence: number, topPence: number): string {
  const pounds = pence / 100;
  return topPence >= 1_000_000 && pounds > 0 ? `£${(pounds / 1000).toLocaleString("en-GB")}K` : `£${pounds.toLocaleString("en-GB")}`;
}

export const averageOrder = ({ orders, salesPence }: Pick<Totals, "orders" | "salesPence">) => (orders === 0 ? "–" : formatPence(Math.round(salesPence / orders)));
