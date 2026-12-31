# 0005: Guest checkout, collection slots and a simulated payment

Date: 15 Dec 2026 (Day 8). Status: accepted for Phase 1. The payment provider is an interim choice.
Changed by [ADR 0040](0040-stripe-test-payments.md): Stripe's test mode, when its keys are set. It also solves the first two known limits.

## Context
FOS-018/019 ask for checkout with a test payment. A failed payment must keep the basket (AC-03) and
a repeated checkout must give exactly one order and one charge (AC-04). A real provider's test
account (Stripe) needs the manager's approval, which is still open.

## Decision
- **Guest checkout**: a name and a UK phone number, so the kitchen can call about a problem. No email,
  no account. The browser doesn't store them and the public order page doesn't show them.
- **Collection slots**: each location has opening hours (at most one period per weekday, local time),
  a preparation time, a slot length and how many days ahead customers can order. Admins change them;
  changes are audited. The API works out the slots in the location's time zone and checks the chosen
  one again when the order is placed. No hours set means no orders.
- **Simulated payment**: `PaymentProvider` is an interface with one implementation that approves or
  declines according to a test token. There are no card fields anywhere. It refuses to start in
  production unless `ALLOW_SIMULATED_PAYMENTS=true`.
- **Order of work**: in one transaction, price the basket again, check the slot, and store the order
  as `pending_payment` with its lines and a pending payment. Then charge, with the order id as the
  provider's idempotency key. Then move the order to `placed` or `cancelled`, only if it is still
  pending, so one request wins when several arrive together.
- **Idempotency**: the browser sends a random key with the order (in the body). It keeps the key while
  the outcome is unknown (connection lost, 5xx) and makes a new one once it is known. The database
  allows one order per `(tenant, key)`. The same key returns the same order; if the details differ
  from an order already placed, the answer is `already_ordered` with that order's id.
- **No surprise totals**: the browser sends the total it showed. If the server's total differs, the
  answer is `basket_changed` and nothing is charged. The browser's number is never used as a price.
- **A public write**: placing an order is the one write that needs no sign-in. The order page is public
  too; its address contains an unguessable id and it is kept out of search engines.

## Consequences
- AC-01, AC-03, AC-04, AC-05 and AC-08 are covered by e2e tests. AC-02 is covered for brands;
  stations come on Day 9.
- **Stripe is more than a swap.** Its card form and bank checks (3-D Secure) run in the browser, and a
  webhook must confirm payments. The order and payment tables and the charge step stay.

## Known limits (before any real use)
- An order left pending by a provider failure stays pending until the customer tries again. Nothing
  cleans it up yet, and a late retry isn't checked against the slot again.
- If the customer changes the order while an earlier attempt is unresolved, they can start a new one.
  With the simulated payment that is harmless. With a real provider the first charge might have gone
  through, so the first attempt must be settled (by its webhook) before a second is allowed.
- No opening periods past midnight. (Added later: a limit on orders per slot, [ADR 0007](0007-orders-per-collection-time.md), and special days, [ADR 0008](0008-special-days.md).)
- No rate limiting on the public endpoints (a hosting decision, as in ADR 0004).
- No retention period for names and phone numbers. Needed before real customers; the data is synthetic.
