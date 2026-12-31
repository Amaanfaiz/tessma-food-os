# 0017: Cancelling an order with a full refund

Date: 23 Dec 2026. Status: accepted for the demo. Payments and refunds are simulated, or in
Stripe's test mode: then money that was only held is let go of ([ADR 0040](0040-stripe-test-payments.md)).

## Context
The kitchen couldn't say no to a paid order ([ADR 0006](0006-stations-and-kitchen-display.md)): when something ran out, the
customer had paid for food nobody could cook.

## Decision
- **Any signed-in role can cancel**, like the other order steps: the kitchen is the first to know. It is recorded in the
  order's history and the activity log. To be confirmed by the manager; making it admins only is a small change.
- **Until it is collected.** A collected order is a complaint, not a cancellation.
- **It can't be undone**, so staff are asked first, with the amount and a reason.
- **The reason is chosen from a list.** The customer reads it on a page whose link may be shared, so there is no free text.
- **Stop cooking first, refund second.** The order is cancelled in one transaction, then the provider is asked for the money.
  If that fails, the order stays cancelled, everyone sees that the refund is still owed, and staff can try again. The order id is
  the refund's idempotency key, so pressing twice can't refund twice.
- **Everything the order used comes back by itself**: its collection time, its use of a discount code and its points
  ([ADR 0016](0016-loyalty.md)), because those are all counted from orders that aren't cancelled.
- **The kitchen screen says so for ten minutes** if someone had started on the order. Otherwise it would just vanish.
- **A cancelled order without a reason was never paid** (a declined payment). It isn't shown in the customer's list; one the
  kitchen cancelled is.
- Repeating the checkout of an order that was cancelled later gives that order, not "you haven't been charged".

## Known limits
- **No money moves.** A real provider confirms refunds later, through a webhook, and they can fail days afterwards.
- The customer is told on their order page only, so staff are reminded to call. Messages need an approved provider.
- Nobody is reminded of a refund that failed: it shows on the order's own page.
- Only whole orders: no refund of one dish, and none after collection.
- Customers can cancel by themselves since [ADR 0041](0041-customers-cancel.md).
- A cancelled order leaves the sales figure of the day it was placed; refunds aren't reported separately.
