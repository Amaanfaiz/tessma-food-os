import type { OfferChannel } from "./customer-list";

/** Automatic messages, prepared but never sent (ADR 0029). Admins only. */
export type MarketingKind = "birthday" | "welcome" | "away";
/** On a prepared message: also one of an offer. */
export const MESSAGE_LABELS = { birthday: "Birthday", welcome: "Welcome", away: "We miss you", offer: "Offer" } as const;
export type MarketingRule = {
  kind: MarketingKind;
  isActive: boolean;
  days: number;
  subject: string;
  text: string;
  discountId: string | null;
  daysRange: { min: number; max: number };
  problem: "code_not_active" | "no_birthday_offer" | null;
  /** Customers who would get it now, whether or not it is on. */
  dueNow: number;
  prepared: number;
  example: { subject: string; body: string };
};
export type MarketingView = { rules: MarketingRule[]; limits: { oneInDays: number; welcomeLateDays: number; awayUntilDays: number } };
export type PreparedMessage = {
  id: string;
  kind: keyof typeof MESSAGE_LABELS;
  channel: OfferChannel;
  at: string;
  /** null for a birthday message: staff don't see whose birthday it is. */
  customer: { id: string; name: string } | null;
  subject: string | null;
  body: string | null;
};
export type PreparedPage = { messages: PreparedMessage[]; nextCursor: string | null };

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

export const KINDS: Record<MarketingKind, { label: string; days: string; words: string; about: (r: MarketingRule, limits: MarketingView["limits"]) => string }> = {
  birthday: {
    label: "Birthday",
    days: "Days before the birthday",
    words: "{name}, {business}, {percent} (the birthday discount from Loyalty) and {code} are filled in for each customer.",
    about: (r) => `${r.days === 0 ? "On" : `From ${days(r.days)} before`} a customer’s birthday, once a year.`,
  },
  welcome: {
    label: "Welcome",
    days: "Days after joining",
    words: "{name}, {business} and {code} are filled in for each customer.",
    about: (r) => `${r.days === 0 ? "Right after" : `${days(r.days)} after`} someone makes an account, once.`,
  },
  away: {
    label: "We miss you",
    days: "Days without an order",
    words: "{name}, {business} and {code} are filled in for each customer.",
    about: (r, l) => `After ${days(r.days)} without an order, once each time. Not for people who left more than ${days(l.awayUntilDays)} ago.`,
  },
};

export const PROBLEMS: Record<NonNullable<MarketingRule["problem"]>, string> = {
  code_not_active: "The discount code isn’t running, so no messages are prepared. Check it under Discounts, or choose another one.",
  no_birthday_offer: "The text promises {percent} off, but there is no birthday offer. Switch it on under Loyalty, or take {percent} out of the text.",
};

export const peopleText = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "customer" : "customers"}`;
export const preparedText = (n: number) => (n === 0 ? "Nothing new to prepare." : `${n.toLocaleString("en-GB")} ${n === 1 ? "message" : "messages"} prepared. Nothing was sent.`);

export const MARKETING_FIELDS = ["days", "subject", "text", "discountId"] as const;
export type MarketingForm = Record<(typeof MARKETING_FIELDS)[number], string>;
export const toMarketingForm = (r: MarketingRule): MarketingForm => ({ days: String(r.days), subject: r.subject, text: r.text, discountId: r.discountId ?? "" });
/** An empty or odd number becomes null, so the API answers with a message instead of us guessing 0. */
export const toMarketingRule = (f: MarketingForm, isActive: boolean) => ({
  isActive,
  days: /^\d{1,4}$/.test(f.days) ? Number(f.days) : null,
  subject: f.subject,
  text: f.text.replaceAll("\r\n", "\n"),
  discountId: f.discountId || null,
});
