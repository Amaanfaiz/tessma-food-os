import { ApiError } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { MessageSender, OrderStatus } from '../generated/prisma/enums.js';
import { MAX_MESSAGES, type KitchenMessageView, type MessageView, type NewMessage } from './messages.schemas.js';

/** For a Prisma `select`: an order's messages. Filter on the driver before showing them to anyone but an admin. */
export const messagesSelect = {
  select: { id: true, sender: true, text: true, createdAt: true, driverId: true },
  orderBy: { id: 'asc' }, // ids are made in order of time
} as const satisfies Prisma.Order$messagesArgs;
type Row = Prisma.OrderMessageGetPayload<{ select: typeof messagesSelect.select }>;

export const toMessage = ({ id, sender, text, createdAt }: Omit<Row, 'driverId'>): MessageView => ({ id, from: sender, text, at: createdAt.toISOString() });

/** What the customer's page shows: messages with the driver who has the order now. null = nobody to write to (ADR 0025). */
export function openMessages(order: { status: OrderStatus; driverId: string | null; messages: Row[] }): MessageView[] | null {
  if (order.status !== 'out_for_delivery' || order.driverId === null) return null;
  return order.messages.filter((m) => m.driverId === order.driverId).map(toMessage);
}

/** For a Prisma `select`: what the kitchen wrote to the customer. */
export const kitchenMessagesSelect = { select: { id: true, text: true, createdAt: true }, orderBy: { id: 'asc' } } as const satisfies Prisma.Order$kitchenMessagesArgs;
export const toKitchenMessage = ({ id, text, createdAt }: { id: string; text: string; createdAt: Date }): KitchenMessageView => ({ id, text, at: createdAt.toISOString() });

/** Lock the order first, and check that this driver has it. False = it was already there. */
export async function addMessage(
  tx: Prisma.TransactionClient,
  at: { tenantId: string; orderId: string; driverId: string; sender: MessageSender; createdAt: Date },
  { key, text }: NewMessage,
): Promise<boolean> {
  const { tenantId, orderId, driverId, sender } = at;
  const known = await tx.orderMessage.findUnique({ where: { tenantId_orderId_key: { tenantId, orderId, key } }, select: { text: true, sender: true, driverId: true } });
  if (known) {
    if (known.text === text && known.sender === sender && known.driverId === driverId) return false;
    throw ApiError.conflict('This message was already sent.');
  }
  if ((await tx.orderMessage.count({ where: { tenantId, orderId, driverId, sender } })) >= MAX_MESSAGES) {
    throw ApiError.conflict('That’s the most messages for one delivery.');
  }
  await tx.orderMessage.create({ data: { ...at, key, text } });
  return true;
}
