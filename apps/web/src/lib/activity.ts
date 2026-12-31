import { calendarDay } from "./collection-text";
import { formatPence } from "./money";

export type ActivityEvent = { id: string; at: string; by: string; action: string; subject: string | null; changes: unknown };
export type ActivityPage = { events: ActivityEvent[]; nextCursor: string | null };

export const AREAS = [
  { key: "changes", label: "Changes, not orders" },
  { key: "menu", label: "Brands and menu" },
  { key: "locations", label: "Locations, stations and tables" },
  { key: "team", label: "Team and passwords" },
  { key: "discounts", label: "Discounts, loyalty and marketing" },
  { key: "customers", label: "Customers, catering and feedback" },
  { key: "orders", label: "Orders in the kitchen" },
  { key: "sign_ins", label: "Sign-ins" },
  { key: "all", label: "Everything" },
] as const;

const ACTIONS: Record<string, string> = {
  "auth.sign_in": "Signed in",
  "auth.sign_out": "Signed out",
  "auth.password_changed": "Changed the password of",
  "brand.created": "Added brand",
  "brand.updated": "Changed brand",
  "category.created": "Added menu category",
  "category.updated": "Changed menu category",
  "product.created": "Added dish",
  "product.updated": "Changed dish",
  "product.sold_out_here": "Marked sold out in one kitchen:",
  "product.back_here": "Put back on the menu of one kitchen:",
  "product.price_asked": "Asked for another price for",
  "product.price_set_here": "Set a price in one kitchen for",
  "product.price_withdrawn": "Took back the price asked for",
  "product.price_approved": "Approved a price for",
  "product.price_declined": "Said no to a price for",
  "modifier_group.created": "Added option group",
  "modifier_group.updated": "Changed option group",
  "modifier.created": "Added option",
  "modifier.updated": "Changed option",
  "tax_rate.created": "Added VAT rate",
  "location.created": "Added location",
  "location.updated": "Changed location",
  "location.brands_set": "Chose the brands at",
  "location.collection_set": "Changed opening hours of",
  "location.special_day_set": "Set a special day at",
  "location.special_day_removed": "Removed a special day at",
  "location.delivery_area_added": "Added a delivery area at",
  "location.delivery_area_changed": "Changed a delivery area at",
  "location.delivery_area_removed": "Removed a delivery area at",
  "location.auto_accept_on": "Started accepting orders automatically at",
  "location.auto_accept_off": "Went back to accepting orders by hand at",
  "location.extra_time_set": "Changed the extra time for new orders at",
  "location.orders_off": "Switched online orders off at",
  "location.orders_on": "Switched online orders on at",
  "location.delivery_paused": "Paused delivery at",
  "location.delivery_resumed": "Started delivery again at",
  "location.station_routes_set": "Chose which station cooks what at",
  "station.created": "Added station",
  "station.updated": "Changed station",
  "table.created": "Added table",
  "table.updated": "Changed table",
  "table.paid": "Took the money at table",
  "table.freed": "Freed table",
  "staff.created": "Added team member",
  "staff.updated": "Changed team member",
  "staff.password_reset": "Reset the password of",
  "discount.created": "Added discount code",
  "discount.updated": "Changed discount code",
  "loyalty.updated": "Changed the loyalty rules",
  "marketing.updated": "Changed an automatic message",
  "campaign.created": "Wrote offer",
  "campaign.updated": "Changed offer",
  "campaign.released": "Released offer",
  "campaign.stopped": "Stopped offer",
  "marketing.run": "Prepared the automatic messages",
  "catering_enquiry.updated": "Updated catering enquiry",
  "catering_enquiry.quoted": "Made a quote for catering enquiry",
  "catering_item.created": "Added to the catering prices:",
  "catering_item.updated": "Changed in the catering prices:",
  "catering_settings.updated": "Changed the rules for catering quotes",
  "customer.offers_stopped": "Stopped sending offers to",
  "feedback.handled": "Dealt with the feedback on order",
  "order.time_changed": "Gave another time to order",
  "order.taken": "Took order",
  "order.paid": "Took the money for order",
  "order.accepted": "Accepted order",
  "order.cancelled": "Cancelled order",
  "order.refunded": "Refunded order",
  "order.completed": "Handed over order",
  "order.out_for_delivery": "Took or sent out order",
  "order.brought_back": "Brought back order",
  "order.message_sent": "Wrote to the customer of order",
  "order.kitchen_message_sent": "Wrote from the kitchen to the customer of order",
  "order.cancel_request_declined": "Didn’t cancel, though the customer asked: order",
  "order.dishes_preparing": "Started dishes of order",
  "order.dishes_ready": "Marked dishes ready of order",
  "order.undo_accept": "Undid accepting order",
  "order.undo_complete": "Undid handing over order",
  "order.undo_send_out": "Undid sending out order",
  "order.undo_prep": "Undid a step of order",
};

/** "product.updated" → "Changed dish". One we have no words for yet is still shown, never hidden. */
export function actionText(action: string): string {
  const plain = action.replace(/[._]/g, " ");
  return ACTIONS[action] ?? plain.charAt(0).toUpperCase() + plain.slice(1);
}

const LABELS: Record<string, string> = {
  isActive: "Active",
  startsOn: "Starts",
  isAvailable: "Available",
  primaryColor: "Colour",
  slug: "Web address",
  addressLine1: "Address",
  rateBps: "Rate",
  vatRateBps: "VAT rate",
  minGuests: "Fewest guests",
  depositPercent: "Deposit percent",
  validDays: "Days to answer",
  version: "Quote number",
  pricePence: "Price",
  priceDeltaPence: "Extra price",
  minSpendPence: "Minimum spend",
  feePence: "Delivery fee",
  minOrderPence: "Minimum order",
  minMinutes: "Shortest time (minutes)",
  maxMinutes: "Longest time (minutes)",
  minSelect: "Choose at least",
  maxSelect: "Choose at most",
  leadMinutes: "Minutes to prepare",
  slotMinutes: "Minutes per collection time",
  minutes: "Minutes later",
  busy: "Extra time when busy",
  maxOrders: "Orders per collection time",
  locationIds: "Kitchens",
  brandIds: "Brands",
  modifierGroupIds: "Option groups",
  modifiers: "Options",
  routes: "Categories",
  pointsPerPound: "Points per £1",
  rewardPoints: "Points for a reward",
  rewardPence: "Reward",
  birthdayPercent: "Birthday percent off",
  birthdayDaysAround: "Days around it",
  nthOrder: "Every how many orders",
  nthOrderPercent: "Percent off for regulars",
  lineIds: "Dishes",
  allergiesRead: "Allergy read",
  amountPence: "Amount",
  totalPence: "Total",
  lines: "Dishes",
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
type Values = Record<string, unknown>;
const isObject = (v: unknown): v is Values => typeof v === "object" && v !== null && !Array.isArray(v);

/** "minSpendPence" → "Minimum spend", "firstDay" → "First day" */
function label(key: string): string {
  const words = key.replace(/Pence$/, "").replace(/([A-Z])/g, " $1").toLowerCase();
  return LABELS[key] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

function hours(value: unknown): string {
  if (value === null) return "Closed all day";
  const list = (Array.isArray(value) ? value : [value]).filter(isObject);
  if (list.length === 0) return "Closed every day";
  return list.map((h) => `${typeof h.weekday === "number" ? `${WEEKDAYS[h.weekday - 1] ?? ""} ` : ""}${String(h.opens)}–${String(h.closes)}`).join(", ");
}

function text(key: string, value: unknown, all: Values): string {
  if (key === "hours") return hours(value);
  if (value === null) return "None";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    const isMoney = key.endsWith("Pence") || (key === "value" && all.kind === "amount");
    if (isMoney && Number.isInteger(value)) return formatPence(value);
    if (key === "rateBps" || key === "vatRateBps") return `${value / 100}%`;
    return key === "value" && all.kind === "percent" ? `${value}%` : value.toLocaleString("en-GB");
  }
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return calendarDay(value);
    return key === "slug" || key === "name" || key === "description" ? value || "Empty" : value.replaceAll("_", " ") || "Empty";
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "None";
    return value.every((v) => typeof v === "string") && !key.endsWith("Ids") ? value.map((v) => v.replaceAll("_", " ")).join(", ") : String(value.length);
  }
  return "Changed";
}

/** The saved values in words. Ids of other records are left out: they tell a reader nothing. */
export function details(changes: unknown): { label: string; text: string }[] {
  if (!isObject(changes)) return [];
  return Object.entries(changes)
    .filter(([key, value]) => value !== undefined && !/(^id|Id)$/.test(key))
    .map(([key, value]) => ({ label: label(key), text: text(key, value, changes) }));
}
