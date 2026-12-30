/** Collection times in words, always on the kitchen's clock, not the visitor's. */
const format = (timeZone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", ...options });

/** "13:30" */
export const slotTime = (iso: string, timeZone: string) =>
  format(timeZone, { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** "18:02", or "14 Dec, 18:02" when that isn't the day the order is for. */
export const stepTime = (iso: string, orderFor: string, timeZone: string) => {
  const day = (at: string) => format(timeZone, { day: "numeric", month: "short" }).format(new Date(at));
  return day(iso) === day(orderFor) ? slotTime(iso, timeZone) : `${day(iso)}, ${slotTime(iso, timeZone)}`;
};

/** "13:10–13:25", or "13:10" when it is one moment. */
export const arrivalTime = ({ from, until }: { from: string; until: string }, timeZone: string) =>
  from === until ? slotTime(from, timeZone) : `${slotTime(from, timeZone)}–${slotTime(until, timeZone)}`;

/** "Tuesday 15 December" */
export const slotDay = (iso: string, timeZone: string) =>
  format(timeZone, { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso)).replace(",", "");

/** "Friday 25 December 2026", from a calendar date like 2026-12-25 (no time zone involved). */
export const calendarDay = (date: string) =>
  format("UTC", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${date}T00:00:00Z`)).replace(",", "");
