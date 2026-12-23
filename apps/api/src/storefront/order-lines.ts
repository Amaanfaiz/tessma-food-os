import type { Prisma } from '../generated/prisma/client.js';
import type { BasketQuote } from './basket.service.js';

/** The rows to store for a priced basket. Everything is copied, so a later menu change alters no order. */
export function toOrderLines(tenantId: string, orderId: string, { basket, products }: BasketQuote, sent: { note?: string }[]): Prisma.OrderLineCreateManyInput[] {
  return basket.lines.map((line, i) => {
    const product = products.get(line.productId);
    if (!product) throw new Error(`Priced line without a product: ${line.productId}`);
    return {
      tenantId,
      orderId,
      brandId: product.brandId,
      productId: line.productId,
      stationId: product.stationId, // null shows as "No station" in the kitchen, never hidden
      productName: line.name,
      note: sent[i].note || null, // priced lines are in the order they were sent
      unitPricePence: line.unitPricePence,
      quantity: line.quantity,
      vatRateBps: product.vatRateBps,
      lineTotalPence: line.lineTotalPence,
      discountPence: line.discountPence,
      modifiers: line.options.map(({ name, priceDeltaPence }) => ({ name, priceDeltaPence })),
    };
  });
}
