import type { OrdersOff } from '../collection/orders-off.js';
import type { KitchenWait } from '../collection/waiting.js';
import { z } from 'zod';
import { CancelReason, type DeliveryProblem, type OrderChannel, type OrderStatus, type PaymentStatus, type PrepStatus } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';
import type { KitchenMessageView } from '../messages/messages.schemas.js';
import { TILL_METHODS, type PaymentMethod } from '../payments/till-payment.js';

/** open = not handed over yet; closed = handed over or cancelled; unpaid = payment never finished. */
export const ORDER_VIEWS = {
  open: ['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery'],
  closed: ['completed', 'cancelled'],
  unpaid: ['pending_payment'],
} as const satisfies Record<string, OrderStatus[]>;

export const listOrdersSchema = z.strictObject({
  view: z.enum(['open', 'closed', 'unpaid']).default('open'),
  locationId: uuid.optional(),
  /** The `nextCursor` of the previous page. */
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const prepSchema = z.strictObject({
  lineIds: z.array(uuid).min(1, 'Choose at least one dish.').max(50),
  to: z.enum(['preparing', 'ready']),
});
/**
 * Takes back one tap. It names the tap instead of meaning "the last step", so pressing Undo twice, or
 * after a colleague moved on, can't take back anything else.
 */
export const undoSchema = z.discriminatedUnion('step', [
  z.strictObject({ step: z.literal('accept') }),
  z.strictObject({ step: z.literal('send_out') }),
  z.strictObject({ step: z.literal('complete') }),
  z.strictObject({
    step: z.literal('prep'),
    /** What the tap had set. */
    from: z.enum(['preparing', 'ready']),
    /** What each dish was before it. */
    lines: z
      .array(z.strictObject({ id: uuid, to: z.enum(['waiting', 'preparing']) }))
      .min(1, 'Choose at least one dish.')
      .max(50)
      .refine((lines) => new Set(lines.map((l) => l.id)).size === lines.length, 'List each dish once.'),
  }).refine((u) => u.lines.every((l) => l.to !== u.from), { message: 'A dish can only go back.', path: ['lines'] }),
]);
/** `allergiesRead`: someone in the kitchen has read what the customer is allergic to (ADR 0021). Nothing sent = no. */
export const acceptSchema = z.strictObject({ allergiesRead: z.boolean().default(false) }).default({ allergiesRead: false });
export type Accept = z.infer<typeof acceptSchema>;
/** Another time for one order: so many minutes after what the customer was told first, so sending it twice changes nothing. 0 = back to that (ADR 0036). */
export const delaySchema = z.strictObject({ minutes: z.int().min(0).max(240) });
export type Delay = z.infer<typeof delaySchema>;
/** Who accepts new orders: `on` = the system, off = staff, one by one (ADR 0032). */
export const autoAcceptSchema = z.strictObject({ on: z.boolean() });
export type AutoAccept = z.infer<typeof autoAcceptSchema>;
export const cancelSchema = z.strictObject({
  reason: z.enum(CancelReason, 'Choose a reason.'),
  /** Staff gave cash or card money back themselves (ADR 0022). Means nothing for an online payment. */
  moneyReturned: z.boolean().default(false),
});
/** Taken by staff, for an order that is paid when it is collected. */
export const paySchema = z.strictObject({ method: z.enum(TILL_METHODS, 'Choose cash or card.') });
export type Pay = z.infer<typeof paySchema>;
/** A customer whose order is accepted. The reason is for the kitchen only. */
export const askToCancelSchema = z.strictObject({ reason: z.string().trim().min(3, 'Tell the kitchen why.').max(200, 'Use 200 characters or fewer.') });
export type AskToCancel = z.infer<typeof askToCancelSchema>;
/** What the customer wrote, and whether the kitchen said no (ADR 0041). */
export interface CancelRequestView {
  reason: string;
  at: string;
  declined: boolean;
}
export type Cancel = z.infer<typeof cancelSchema>;
export type ListOrders = z.infer<typeof listOrdersSchema>;
export type PrepChange = z.infer<typeof prepSchema>;
export type Undo = z.infer<typeof undoSchema>;

/** Where it was taken, and what is still to pay (ADR 0022). */
export interface OrderOrigin {
  channel: OrderChannel;
  /** Eaten in, at this table. */
  tableLabel: string | null;
  /** Has to be paid before it is handed over. */
  unpaid: boolean;
}
export interface OrderSummary extends OrderOrigin {
  id: string;
  reference: string;
  status: OrderStatus;
  locationName: string;
  timeZone: string;
  /** null = a counter order without a name. */
  customerName: string | null;
  brandNames: string[];
  itemCount: number;
  totalPence: number;
  collectionAt: string;
  /** null = collected. */
  delivery: { from: string; until: string } | null;
  createdAt: string;
}
export interface KitchenLine {
  id: string;
  name: string;
  brandName: string;
  options: string[];
  quantity: number;
  /** The customer's wish for this dish. */
  note: string | null;
  /** Null: no station was set up for it, or its station is switched off. Someone must still cook it. */
  stationId: string | null;
  prepStatus: PrepStatus;
}
/** For a screen on the kitchen wall: no customer name, phone or address. Allergies are there, because whoever cooks must see them. */
export interface KitchenOrder extends OrderOrigin {
  id: string;
  reference: string;
  status: OrderStatus;
  /** When it must be ready. */
  collectionAt: string;
  /** What the customer was told first. */
  promisedAt: string;
  /** Of a new order: when somebody must have accepted it. After that the screen warns (ADR 0037). null = accepted. */
  answerBy: string | null;
  isDelivery: boolean;
  allergies: string | null;
  /** To pack with it (ADR 0031). */
  cutlerySets: number;
  napkins: boolean;
  /** The driver who took it. Null = nobody yet, or the kitchen sent it out itself. */
  driverName: string | null;
  /** Why the last driver brought it back, until it goes out again. */
  deliveryProblem: DeliveryProblem | null;
  /** What the kitchen wrote to the customer, oldest first (ADR 0033). */
  messages: KitchenMessageView[];
  /** The customer wants to cancel it. null = no. */
  cancelRequest: CancelRequestView | null;
  lines: KitchenLine[];
}
export interface KitchenBoard {
  /** The server's time, so a kitchen tablet with a wrong clock still shows the right orders as late. */
  now: string;
  location: { id: string; name: string; timeZone: string; autoAccept: boolean; ordersOff: OrdersOff | null; wait: KitchenWait };
  stations: { id: string; name: string }[];
  orders: KitchenOrder[];
  /** Cancelled a moment ago while someone may be cooking it: it must not just vanish from the screen. */
  cancelled: { id: string; reference: string }[];
}
export interface OrderDetail extends Omit<OrderSummary, 'brandNames' | 'itemCount' | 'delivery'> {
  customerPhone: string | null;
  delivery: { from: string; until: string; line1: string; line2: string | null; city: string; postcode: string; note: string | null; feePence: number } | null;
  /** Before the discount. */
  subtotalPence: number;
  discount: { code: string; amountPence: number } | null;
  /** Loyalty offer and points together (ADR 0016). */
  rewardsPence: number;
  vatPence: number;
  /** On the bill of guests who haven't paid yet (ADR 0028). */
  openTable: { locationId: string; tableId: string } | null;
  paymentStatus: PaymentStatus | null;
  paymentMethod: PaymentMethod | null;
  /** Paid online without a card: only a demo does that. */
  paymentSimulated: boolean;
  /** Cancelled by staff, or by the customer in time. `refunded: false` = if it was paid, the refund isn't confirmed: cancel again to retry it. `heldOnly`: the money was never taken. */
  cancellation: { reason: CancelReason; refunded: boolean; heldOnly: boolean } | null;
  lines: (KitchenLine & { stationName: string | null; unitPricePence: number; lineTotalPence: number })[];
  /** Oldest first. `by` is null for the system (checkout), and for a customer who cancelled. `undone`: the order went back to this status. */
  history: { status: OrderStatus; at: string; by: string | null; undone: boolean }[];
}
