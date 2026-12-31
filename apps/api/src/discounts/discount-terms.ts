import { toTime } from '../collection/collection.schemas.js';
import type { DiscountKind } from '../generated/prisma/enums.js';

export interface DiscountTerms {
  code: string;
  kind: DiscountKind;
  value: number;
  minSpendPence: number;
  /** YYYY-MM-DD */
  firstDay: string;
  lastDay: string | null;
  /** By the kitchen's clock, when ordering. */
  fromMinute: number | null;
  untilMinute: number | null;
  maxUses: number | null;
  maxUsesPerCustomer: number | null;
  /** Empty = all. */
  kitchens: string[];
}

const pounds = (pence: number) => (pence % 100 === 0 ? `£${pence / 100}` : `£${(pence / 100).toFixed(2)}`);
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const day = (date: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

/** When and where a code works, in words. Added to every offer from the code itself, so a message can't promise something else (ADR 0038). */
export function termsText(t: DiscountTerms, today: string): string {
  const starts = t.firstDay > today ? t.firstDay : null;
  return [
    `Code ${t.code}: ${t.kind === 'percent' ? `${t.value}%` : pounds(t.value)} off${t.minSpendPence > 0 ? ` orders from ${pounds(t.minSpendPence)}` : ' your order'}.`,
    t.kitchens.length > 0 && `Only at ${list(t.kitchens)}.`,
    t.fromMinute !== null && t.untilMinute !== null && `Order between ${toTime(t.fromMinute)} and ${toTime(t.untilMinute)}.`,
    starts && t.lastDay ? `From ${day(starts)} to ${day(t.lastDay)}.` : starts ? `From ${day(starts)}.` : t.lastDay && `Last day: ${day(t.lastDay)}.`,
    t.maxUsesPerCustomer !== null && `You can use it ${t.maxUsesPerCustomer === 1 ? 'once' : `${t.maxUsesPerCustomer} times`}, when you are signed in.`,
    t.maxUses !== null && `For the first ${t.maxUses.toLocaleString('en-GB')} orders.`,
  ]
    .filter(Boolean)
    .join(' ');
}
