/** Collection times in words, always on the kitchen's clock, not the visitor's. */
const format = (timeZone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", ...options });

/** "13:30" */
export const slotTime = (iso: string, timeZone: string) =>
  format(timeZone, { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** "Tuesday 15 December" */
export const slotDay = (iso: string, timeZone: string) =>
  format(timeZone, { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso)).replace(",", "");
