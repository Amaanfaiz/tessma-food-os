# 0019: Delivery at checkout

Date: 23 Dec 2026. Status: accepted for the demo; the rules and the VAT rate are for the manager and the accountant to confirm.

## Context
Kitchens say where they deliver (ADR 0018). Now customers can order a delivery. Second of four parts; drivers come next.

## Decision
- **`collection_at` stays "when the kitchen must have it ready"**, for both kinds. The kitchen screen, late warnings and the limit
  per time work the same, and deliveries and collections share that limit.
- **The arrival follows from it.** An area's times count from ordering, and the kitchen's preparation time is part of them. Road
  time = shortest time − preparation time (at least 0). The arrival is a window as long as longest − shortest. Copied to the order.
- **The fee comes after everything else.** Codes, offers and points take money off the food only, and the fee earns no points.
- **The minimum counts the food after codes and offers.** Points don't lower it: they are the customer's own.
- **VAT inside the fee** uses the kitchen's `delivery_vat_rate_bps` (20% unless changed), copied to the order like every rate.
- **One more status, `out_for_delivery`**, between ready and completed, for deliveries only. Any staff role marks it and can take
  it back. An order can be cancelled until it is delivered, and the refund includes the fee.
- **The address is only on the staff order page.** Not on the kitchen screen, and not on the customer's page: anyone with that
  link can open it, so it shows the postcode only.
- **Sales include delivery fees**, shown on their own line too. Brands and dishes don't count them.
- The database refuses half an address, a fee on a collected order, and a total that doesn't add up.

## Known limits
- The address isn't checked against a real address list, and isn't kept for the next order.
- Addresses are kept as long as the order. How long that should be needs a decision before real customers.
- The VAT rate for delivery has no screen yet.
- If an admin changes an area's times while someone is checking out, the order gets the new times. A new fee is always shown first.
- A delivery can arrive shortly after closing time, because closing time is about when the food is ready.
- No note for the driver, no tip, and no limit of its own on deliveries.
