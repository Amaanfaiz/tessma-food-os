import { parsePounds } from "./money";
import type { Quote, QuoteState } from "./quotes";

export const EVENT_TYPES = {
  private_party: "Birthday or private party",
  wedding: "Wedding",
  corporate: "Company event or conference",
  office_lunch: "Office lunch",
  community: "Community event",
  other: "Something else",
} as const;
export type EventType = keyof typeof EVENT_TYPES;

export const ENQUIRY_STATUS = {
  new: { label: "New", tone: "info" },
  contacted: { label: "Contacted", tone: "warning" },
  won: { label: "Going ahead", tone: "success" },
  lost: { label: "Not going ahead", tone: "neutral" },
} as const;
export type EnquiryStatus = keyof typeof ENQUIRY_STATUS;

export type EnquirySummary = {
  id: string;
  reference: string;
  status: EnquiryStatus;
  eventType: EventType;
  /** A calendar date, YYYY-MM-DD. */
  eventDate: string;
  guests: number;
  customerName: string;
  createdAt: string;
  /** The newest quote; null = none yet. */
  quote: { state: QuoteState; totalPence: number } | null;
};
export type EnquiryPage = { enquiries: EnquirySummary[]; nextCursor: string | null };
export type EnquiryDetail = EnquirySummary & {
  venue: string;
  budgetPence: number | null;
  dietaryNeeds: string;
  message: string;
  customerPhone: string;
  customerEmail: string;
  /** Newest first. */
  quotes: Quote[];
  /** `by: null` = the customer. */
  history: { status: EnquiryStatus; note: string; at: string; by: string | null }[];
};

/** What the customer typed, as text. */
export const ENQUIRY_FIELDS = ["eventType", "eventDate", "guests", "venue", "budget", "dietaryNeeds", "message", "name", "phone", "email"] as const;
export type EnquiryForm = Record<(typeof ENQUIRY_FIELDS)[number], string>;

/** The form as the API wants it. A number that can't be read is sent as 0, which the API answers with the right message. */
export function toEnquiry({ guests, budget, ...text }: EnquiryForm) {
  const amount = budget.replaceAll(",", "");
  return {
    ...text,
    guests: /^\d{1,6}$/.test(guests) ? Number(guests) : 0,
    budgetPence: amount === "" ? null : (parsePounds(amount) ?? 0),
  };
}
