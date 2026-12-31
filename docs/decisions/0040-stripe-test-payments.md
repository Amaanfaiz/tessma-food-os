# 0040: Card payments through Stripe, in test mode

Date: 31 Dec 2026. Status: accepted. The manager allowed a Stripe test account on 28 Dec 2026.

## Context
Payments were simulated ([ADR 0005](0005-checkout-slots-and-simulated-payment.md)). US-06-001 asks for card, Apple Pay and Google
Pay, with an order that is only placed once Stripe confirms it, and card numbers that never reach us.

## Decision
- **Stripe's card form inside our own checkout** (the Payment Element). Customers don't leave the page. The fields are Stripe's own
  page inside ours, so our code and our server never see a card number. Stripe learns the order number and the amount, nothing else
  from us.
- **Hold first, take later.** The money is held when the order is placed and taken when the kitchen accepts, by hand or
  automatically. If an order is cancelled before that, the hold is let go of and nothing ever leaves the customer's account.
- **Nobody answers: a person decides.** The warning of [ADR 0037](0037-unanswered-orders.md) stays; no order is cancelled by itself.
- **After 6 days the money is taken anyway**, accepted or not, because banks let go of a hold after about 7 days and kitchens can
  take orders 14 days ahead. If a hold is gone all the same, the order shows up under "Needs attention" as "Not paid".
- **The payment is announced before it is paid** (`open`), and its reference is stored. Whatever is lost after that, it can be found.
- **Three ways to finish a payment, one piece of code** (`OrderPaymentsService`): the checkout itself, Stripe's message (webhook), and
  a timer every minute. All three ask Stripe how the payment stands and may run at the same time; the first one changes the order. So it
  also works without a webhook, on a computer that Stripe can't reach.
- **The bank's check (3-D Secure)**: the checkout answers with a secret for Stripe's window. The browser then sends the same checkout
  again. What the browser says about the outcome is never believed.
- **15 minutes to finish**, as long as the collection time is kept. After that the payment is closed at Stripe; if it was paid at the last moment,
  the money goes back.
- **One order, one try.** A declined payment is closed at Stripe, so nobody can finish it later. Paying again is a new order.
- **Changing the order while a try is unclear** first ends that try. This was a known limit of ADR 0005.
- **Test mode only.** The API refuses to start with a live key, and in production without `ALLOW_SIMULATED_PAYMENTS=true`. Without keys
  payments are simulated as before, which is what the automatic tests and CI use.
- **Tested against a stand-in for Stripe** (`test/fake-stripe.ts`): no network and no keys in the tests.
  Tried by hand on 31 Dec 2026 against Stripe's own test mode: paid, declined, bank check approved and refused, taken, refunded, let go of,
  and a page closed right after the bank's check.

## Known limits
- **Apple Pay and Google Pay** need a public https address that is registered with Stripe, so they don't show on localhost.
- Pay by Bank isn't offered: it can't hold money, so it needs its own rules.
- A refund can fail days later. Stripe tells us, but we don't listen for that yet.
- No refund of part of the money, no receipts, no list of payouts (US-06-002, US-06-004, US-06-005).
- The strictest browser rules (a Content-Security-Policy) aren't set yet. They must allow `js.stripe.com` and `api.stripe.com`.
- Before real money: live keys, the business's own Stripe account, a webhook, and a check of who may give refunds.
