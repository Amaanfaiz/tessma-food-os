import { EVENT_TYPES, type EventType } from "./catering";
import { calendarDay, slotDay, slotTime } from "./collection-text";
import { ratingText } from "./feedback";
import { wantedPrice } from "./kitchen-dishes";
import { formatPence } from "./money";
import { DELIVERY_PROBLEMS, type DeliveryProblem } from "./order-types";

/** What somebody has to do now (ADR 0026), as the API returns it: most urgent first. */
export type AttentionOrder = {
  id: string;
  reference: string;
  locationId: string;
  locationName: string;
  timeZone: string;
  dueAt: string;
  totalPence: number;
  deliveryProblem: DeliveryProblem | null;
};
/** Takes no online orders. `until` null = until someone switches them on. */
export type AttentionKitchen = { id: string; name: string; timeZone: string; until: string | null };
export type AttentionRating = { id: string; reference: string; locationName: string; rating: number };
/** A manager's new price. null = the brand's price again. */
export type AttentionPrice = { id: string; dish: string; locationName: string; nowPence: number; pricePence: number | null; brandPricePence: number };
export type AttentionEnquiry = {
  id: string;
  reference: string;
  eventType: EventType;
  eventDate: string;
  guests: number;
  answer: { answer: "accepted" | "declined"; version: number; totalPence: number } | null;
};
type Group<K extends string, T> = { kind: K; count: number; items: T[] };
export type AttentionGroup =
  | Group<"refund" | "payment_lost" | "brought_back" | "not_accepted" | "late_delivery" | "late", AttentionOrder>
  | Group<"orders_off", AttentionKitchen>
  | Group<"price_request", AttentionPrice>
  | Group<"low_rating", AttentionRating>
  | Group<"quote_answered" | "new_enquiry", AttentionEnquiry>;

/** `title` is the link; `label` says what kind of problem it is. */
export type AttentionLine = { key: string; href: string; label: string; tone: "danger" | "warning" | "info"; title: string; detail: string };
/** `more`: how many are not listed. */
export type AttentionSection = { lines: AttentionLine[]; more: { count: number; href: string; label: string } | null };

const ORDER_WORDS = {
  refund: { label: "Money owed", tone: "danger", detail: (o: AttentionOrder) => `${formatPence(o.totalPence)} not given back yet. Open it and cancel again.` },
  payment_lost: { label: "Not paid", tone: "danger", detail: (o: AttentionOrder) => `The bank let go of ${formatPence(o.totalPence)} before we took it. Call the customer.` },
  brought_back: { label: "Brought back", tone: "danger", detail: (o: AttentionOrder) => (o.deliveryProblem ? DELIVERY_PROBLEMS[o.deliveryProblem] : "") },
  not_accepted: { label: "Not accepted", tone: "danger", detail: (o: AttentionOrder) => `Must be ready ${when(o)}` },
  late_delivery: { label: "Late delivery", tone: "danger", detail: (o: AttentionOrder) => `Should have arrived ${when(o)}` },
  late: { label: "Late", tone: "warning", detail: (o: AttentionOrder) => `Should have been ready ${when(o)}` },
} as const;
const when = ({ dueAt, timeZone }: AttentionOrder) => `at ${slotTime(dueAt, timeZone)}, ${slotDay(dueAt, timeZone)}`;

/** Each problem in words, with a link to the page where it is solved. */
export function attentionSections(groups: AttentionGroup[]): AttentionSection[] {
  return groups.map((group) => {
    const { label, href, lines } = describe(group);
    const hidden = group.count - group.items.length;
    return { lines, more: hidden > 0 ? { count: hidden, href, label } : null };
  });
}

function describe(group: AttentionGroup): { label: string; href: string; lines: AttentionLine[] } {
  switch (group.kind) {
    case "orders_off":
      return {
        label: "Orders off",
        href: "/staff/locations",
        lines: group.items.map((k) => ({
          key: `kitchen-${k.id}`,
          href: `/staff/kitchen/${k.id}`,
          label: "Orders off",
          tone: "warning",
          title: k.name,
          detail: k.until ? `No online orders until ${slotTime(k.until, k.timeZone)}` : "No online orders until someone switches them on",
        })),
      };
    case "price_request":
      return {
        label: "Price to approve",
        href: "/staff/dishes",
        lines: group.items.map((p) => ({
          key: `price-${p.id}`,
          href: "/staff/dishes",
          label: "Price to approve",
          tone: "info",
          title: p.dish,
          detail: `${p.locationName} · from ${formatPence(p.nowPence)} to ${wantedPrice(p.pricePence, p.brandPricePence)}`,
        })),
      };
    case "low_rating":
      return {
        label: "Low rating",
        href: "/staff/feedback",
        lines: group.items.map((r) => ({
          key: `rating-${r.id}`,
          href: "/staff/feedback",
          label: "Low rating",
          tone: "warning",
          title: `Order ${r.reference}`,
          detail: `${r.locationName} · ${ratingText(r.rating)}`,
        })),
      };
    case "quote_answered":
    case "new_enquiry": {
      const label = group.kind === "new_enquiry" ? "New enquiry" : "Quote answered";
      return {
        label,
        href: "/staff/catering",
        lines: group.items.map((e) => ({
          key: `enquiry-${e.id}`,
          href: `/staff/catering/${e.id}`,
          label: group.kind === "new_enquiry" ? label : e.answer?.answer === "accepted" ? "Quote accepted" : "Quote declined",
          tone: "info",
          title: `Catering ${e.reference}`,
          detail:
            `${EVENT_TYPES[e.eventType]} for ${e.guests}, ${calendarDay(e.eventDate)}` +
            (group.kind === "quote_answered" && e.answer ? ` · quote ${e.answer.version}: ${formatPence(e.answer.totalPence)}. Add an update once you’ve followed it up.` : ""),
        })),
      };
    }
    default: {
      const { label, tone, detail } = ORDER_WORDS[group.kind];
      // Accepting and cooking happen on the kitchen screen; the rest needs the order's own page.
      const inKitchen = group.kind === "not_accepted" || group.kind === "late";
      return {
        label,
        href: "/staff/orders",
        lines: group.items.map((o) => ({
          key: `order-${o.id}`,
          href: inKitchen ? `/staff/kitchen/${o.locationId}` : `/staff/orders/${o.id}`,
          label,
          tone,
          title: `Order ${o.reference}`,
          detail: [o.locationName, detail(o)].filter(Boolean).join(" · "),
        })),
      };
    }
  }
}
