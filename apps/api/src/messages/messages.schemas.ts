import { z } from 'zod';
import type { MessageSender } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { shortText } from '../storefront/storefront.schemas.js';

/** Each side, per trip. Far more than a delivery needs, so nobody can fill the database through a link. */
export const MAX_MESSAGES = 50;

export const sendMessageSchema = z.strictObject({
  text: shortText(300).pipe(z.string().min(1, 'Write a message first.')),
  /** The same key again (a double tap, a retry) adds nothing. */
  key: uuid,
});
export type NewMessage = z.infer<typeof sendMessageSchema>;

/** From the kitchen, per order (ADR 0033). */
export const MAX_KITCHEN_MESSAGES = 20;
/** One way: the customer reads it on their order's page. */
export interface KitchenMessageView {
  id: string;
  text: string;
  at: string;
}
export interface MessageView {
  id: string;
  from: MessageSender;
  text: string;
  at: string;
}
/** For an admin looking into a complaint: every trip of the order, oldest first. */
export interface StaffMessageView extends MessageView {
  driverName: string;
}
