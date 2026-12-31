import type { Diet, Spice } from "./diets";
import type { KitchenMessage, Message } from "./messages";

/** Shapes the public storefront API returns (no internal fields). Safe for client components. */
export type StorefrontBrand = { slug: string; name: string; description: string; primaryColor: string; /** A drawing (lib/pictures). */ picture: string | null; /** lib/photos */ photo: string | null };
/** No new online orders for now. `until` null = until the kitchen switches them on. */
export type OrdersOff = { until: string | null };
export type StorefrontLocation = {
  slug: string;
  name: string;
  addressLine1: string;
  city: string;
  postcode: string;
  /** Whether it is worth asking for a postcode. */
  delivery: "on" | "paused" | "none";
  ordersOff: OrdersOff | null;
  timeZone: string;
  brands: StorefrontBrand[];
};
export type DeliveryAnswer =
  | { postcode: string; delivers: true; feePence: number; minOrderPence: number; minMinutes: number; maxMinutes: number }
  | { postcode: string; delivers: false; reason: "outside" | "paused" | "no_delivery" };
export type StorefrontInfo = { name: string; locations: StorefrontLocation[] };
export type StorefrontOptionGroup = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { id: string; name: string; priceDeltaPence: number; /** Added to those of the dish. */ allergens: string[] }[];
};
export type StorefrontProduct = {
  id: string;
  name: string;
  description: string;
  pricePence: number;
  allergens: string[];
  /** Confirmed by the business. Empty = not confirmed, never "no". */
  diets: Diet[];
  /** Every level it can be ordered at. */
  spice: Spice[];
  picture: string | null;
  photo: string | null;
  isAvailable: boolean;
  optionGroups: StorefrontOptionGroup[];
};
export type StorefrontMenu = {
  brand: StorefrontBrand;
  categories: { id: string; name: string; products: StorefrontProduct[] }[];
};

export type BasketLineInput = { productId: string; optionIds: string[]; quantity: number; /** For the kitchen. */ note?: string };
export type PricedLine = {
  productId: string;
  name: string;
  brand: { slug: string; name: string };
  options: { id: string; name: string; priceDeltaPence: number }[];
  optionIds: string[];
  quantity: number;
  unitPricePence: number;
  lineTotalPence: number;
  discountPence: number;
  vatPence: number;
  problem: { code: string; message: string } | null;
};
export type PricedBasket = {
  lines: PricedLine[];
  itemCount: number;
  subtotalPence: number;
  /** The code the customer typed. With a problem it takes nothing off. */
  discount: { code: string; problem: string | null; /** It would work after signing in. */ needsAccount?: boolean } | null;
  discountPence: number;
  /** An automatic loyalty offer. */
  offer: { kind: OfferKind; percent: number; amountPence: number } | null;
  /** null = a guest, or no loyalty here. */
  points: { balance: number; canUse: number; canUsePence: number; used: number; amountPence: number } | null;
  /** null = collected. With a problem it can't be ordered like this. */
  delivery: DeliveryQuote | null;
  /** What this order would earn, also shown to a guest (who doesn't get them). */
  pointsToEarn: number;
  /** What the customer pays, delivery included. */
  totalPence: number;
  vatPence: number;
  canCheckout: boolean;
};
export type DeliveryQuote = {
  postcode: string;
  feePence: number;
  /** From the kitchen being ready to the earliest arrival. */
  travelMinutes: number;
  /** From the earliest to the latest arrival. */
  windowMinutes: number;
  problem: string | null;
};
/** When a delivery should arrive. */
export type Arrival = { from: string; until: string };
export type OfferKind = "birthday" | "nth_order";
export type OrderDiscount = { code: string; amountPence: number };

export type CollectionSlots = { timeZone: string; ordersOff: OrdersOff | null; /** How long a new order takes, only while that is longer than usual. */ busyMinutes: number | null; days: { date: string; slots: string[] }[] };
export type OrderStatus = "pending_payment" | "placed" | "accepted" | "preparing" | "ready" | "out_for_delivery" | "completed" | "cancelled";

/** When the order reached a step of its way, by the server's clock. */
export type OrderStep = { status: OrderStatus; at: string };
/** When it should be ready, or arrive. `late` = that time has passed. */
export type Expected = { from: string; until: string; late: boolean; /** What we said first, if that has changed. */ was: Arrival | null };
/** What somebody may still do with their own order: cancel it, or ask the kitchen. */
export type OwnOrder = { canCancel: boolean; canAsk: boolean; /** They asked. */ request: { declined: boolean } | null };
export type CancelReason = "sold_out" | "too_busy" | "kitchen_closed" | "customer_asked" | "other";
/** A paid order was cancelled. `refunded: false` = the money is still on its way. `heldOnly`: it was never taken. */
export type Cancellation = { reason: CancelReason; refunded: boolean; heldOnly?: boolean };
export type CustomerOrder = {
  id: string;
  reference: string;
  status: OrderStatus;
  cancellation: Cancellation | null;
  location: { slug: string; name: string; addressLine1: string; city: string; postcode: string; timeZone: string; phone: string | null };
  collectionAt: string;
  /** null = collected. No address: the page may be shared. */
  delivery: (Arrival & { postcode: string; feePence: number }) | null;
  lines: { name: string; brandName: string; options: string[]; quantity: number; lineTotalPence: number }[];
  subtotalPence: number;
  discount: OrderDiscount | null;
  /** Loyalty offer and points together. */
  rewardsPence: number;
  /** Theirs once they have the order. */
  pointsEarned: number;
  totalPence: number;
  vatPence: number;
  /** Already rated. */
  feedbackSent: boolean;
  steps: OrderStep[];
  expected: Expected | null;
  /** null = no driver to write to. */
  driverMessages: Message[] | null;
  /** From the kitchen. Empty once the order is finished. */
  kitchenMessages: KitchenMessage[];
  /** null = someone else with the link. */
  yours: OwnOrder | null;
};
