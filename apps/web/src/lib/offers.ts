import { dateTimeText } from "./customer-list";
import { offer, type Discount } from "./discounts";
import { peopleText } from "./marketing";

/** An offer to everyone who said yes to offers: written, then released by an admin (ADR 0038). Nothing is really sent yet. */
export type OfferSummary = {
  id: string;
  subject: string;
  status: "draft" | "scheduled" | "done" | "stopped";
  sendAt: string | null;
  recipients: number | null;
  code: string | null;
};
export type Offer = OfferSummary & {
  text: string;
  discountId: string | null;
  /** Who would get it now. */
  people: { email: number; sms: number };
  problem: "code_not_active" | null;
  example: { subject: string; body: string };
  used: { orders: number; givenPence: number } | null;
};

export const OFFER_STATUS = {
  draft: { label: "Draft", tone: "neutral" },
  scheduled: { label: "Planned", tone: "info" },
  done: { label: "Done", tone: "success" },
  stopped: { label: "Stopped", tone: "warning" },
} as const;

export function whenText({ status, sendAt, recipients }: Pick<OfferSummary, "status" | "sendAt" | "recipients">, timeZone: string): string {
  if (!sendAt) return "Not planned yet";
  const when = dateTimeText(sendAt, timeZone);
  if (status === "scheduled") return `Goes out ${when}`;
  return `${status === "stopped" ? "Stopped after" : "Prepared for"} ${peopleText(recipients ?? 0)}, ${when}`;
}

/** "120 customers: 100 by email, 20 by text" */
export function reachText({ email, sms }: Offer["people"]): string {
  return `${peopleText(email + sms)}: ${email.toLocaleString("en-GB")} by email, ${sms.toLocaleString("en-GB")} by text`;
}

/** Codes an offer can name: running, starting later, or the one it already has. */
export const codeChoices = (discounts: Discount[], chosen: string | null) =>
  discounts.filter((d) => d.status === "active" || d.status === "scheduled" || d.id === chosen).map((d) => ({ id: d.id, label: `${d.code}: ${offer(d)}` }));

export const OFFER_FIELDS = ["subject", "text", "discountId"] as const;
export type OfferForm = Record<(typeof OFFER_FIELDS)[number], string>;
export const toOffer = (f: OfferForm) => ({ subject: f.subject, text: f.text.replaceAll("\r\n", "\n"), discountId: f.discountId || null });
