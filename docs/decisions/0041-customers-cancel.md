# 0041: Customers cancel their own order

Date: 31 Dec 2026. Status: accepted for the demo (US-06-003).

## Context
Only staff could cancel ([ADR 0017](0017-cancelling-orders.md)). Once a kitchen accepts, its receipt is printed and it may start to cook.

## Decision
- **Until the kitchen accepts, customers cancel by themselves**, for free. It counts as "the customer asked": the refund, points, code
  and collection time follow as for any cancelled order. With Stripe the hold is let go of ([ADR 0040](0040-stripe-test-payments.md)).
- **After that the kitchen decides.** The customer asks once, with a reason, or calls. The kitchen's screen rings and shows the reason on the
  order, with "Answer": yes cancels and refunds, no lets it go on. After a no, staff can still cancel. Once a driver has it, they can only call.
- **A kitchen that accepts automatically** ([ADR 0032](0032-accepting-automatically.md)) starts at once, so there customers can only ask.
- **Both at the same moment:** the order is locked first, so one of them wins and the other is told.
- **Only who placed it.** The page's address may be shared, so it proves nothing. The checkout's key does: a random id made by the browser
  that ordered, which no answer of ours repeats. The website keeps it in a cookie that scripts can't read, for two weeks, and signing out
  removes it. The session of the account that ordered works too, on any device. Everyone else gets 403 and doesn't see the buttons.
- **The reason is for the kitchen only**: it isn't on the shared page or in the activity log.
- **What the customer does is in the order's history**, not in the activity log: that one is about staff.
- **Each kitchen can have a phone number**, set by admins. The examples use numbers that Ofcom keeps for made-up use.

## Known limits
- A yes gives all the money back, also when the kitchen has started. Giving back a part needs partial refunds first.
- How long customers can cancel isn't a setting yet.
- Whoever clears their cookies, or changes browser without an account, can only call.
- A question that nobody answers stays open; it isn't in "What needs attention" yet.
