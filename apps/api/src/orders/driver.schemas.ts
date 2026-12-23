import { z } from 'zod';
import { DeliveryProblem } from '../generated/prisma/enums.js';
import type { MessageView } from '../messages/messages.schemas.js';

/** `mistake`: took it by accident, so there is nothing the kitchen has to solve. */
export const returnSchema = z.strictObject({ reason: z.enum([...Object.values(DeliveryProblem), 'mistake'], 'Choose a reason.') });
export type ReturnOrder = z.infer<typeof returnSchema>;

interface Delivery {
  id: string;
  reference: string;
  locationName: string;
  timeZone: string;
  arrival: { from: string; until: string };
  itemCount: number;
}
/** Not taken yet, so only roughly where it goes: the first half of the postcode. */
export interface WaitingDelivery extends Delivery {
  area: string;
}
/** Only while this driver has it: once delivered or brought back, name, phone and address are gone. */
export interface MyDelivery extends Delivery {
  customerName: string;
  customerPhone: string;
  /** From the customer: "ring the bell". */
  note: string | null;
  address: { line1: string; line2: string | null; city: string; postcode: string };
  lines: { name: string; options: string[]; quantity: number }[];
  /** With this customer, on this driver's own trips only. Oldest first. */
  messages: MessageView[];
}
export interface DriverBoard {
  /** The server's time: a phone's clock may be wrong. */
  now: string;
  mine: MyDelivery[];
  waiting: WaitingDelivery[];
  /** Cancelled a moment ago while this driver had it: it must not just vanish. */
  cancelled: { id: string; reference: string }[];
}
