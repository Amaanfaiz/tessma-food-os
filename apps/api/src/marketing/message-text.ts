import type { MarketingKind } from '../generated/prisma/enums.js';

/** What may stand between curly brackets, and in which message. */
const PLACEHOLDERS: Record<string, { only?: MarketingKind }> = { name: {}, business: {}, code: {}, percent: { only: 'birthday' } };
const IN_BRACKETS = /\{([^{}]*)\}/g;
const DAY = 86_400_000;

export const uses = (text: string, placeholder: string) => text.includes(`{${placeholder}}`);

/** What is wrong with these words, for next to the field. null = nothing. */
export function wordsProblem(kind: MarketingKind, words: string): string | null {
  const names = [...words.matchAll(IN_BRACKETS)].map((m) => m[1]);
  const allowed = Object.keys(PLACEHOLDERS).filter((p) => (PLACEHOLDERS[p].only ?? kind) === kind);
  if (names.some((n) => !allowed.includes(n)) || /[{}]/.test(words.replace(IN_BRACKETS, ''))) {
    return `Between { and } you can only use: ${allowed.join(', ')}.`;
  }
  return new Set(names).size < names.length ? 'Use each word between { and } only once.' : null;
}

export interface Fill {
  name: string;
  business: string;
  code: string;
  percent: string;
}
/** One pass, so a customer called "{code}" stays "{code}". */
export const fill = (words: string, values: Fill) => words.replace(IN_BRACKETS, (whole, name: string) => (name in values ? values[name as keyof Fill] : whole));

/** At the end of every message, whatever an admin writes: how to stop them. */
export const stopLine = (business: string) => `You get this because you said yes to offers from ${business}. You can stop them at any time in your account.`;

export const firstName = (name: string) => name.trim().split(/\s+/)[0];

/** The birthdays from today (YYYY-MM-DD) to so many days ahead. 29 February counts as 1 March in other years. */
export function birthdaysAhead(today: string, daysBefore: number): { day: number; month: number; year: number }[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: daysBefore + 1 }, (_, i) => new Date(start + i * DAY)).flatMap((date) => {
    const [day, month, year] = [date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear()];
    const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
    return [{ day, month, year }, ...(day === 1 && month === 3 && !leap ? [{ day: 29, month: 2, year }] : [])];
  });
}
