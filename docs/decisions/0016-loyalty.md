# 0016: Loyalty points and offers

Date: 22 Dec 2026. Status: accepted for the demo; the numbers are for the manager to confirm.

## Context
Customers with an account ([ADR 0015](0015-customer-accounts.md)) should have a reason to come back: points, something
on their birthday, and something for every fifth order.

## Decision
- **The rules are data.** Admins set every number and can switch it all off. The seed has demo numbers: 10 points per £1,
  100 points = 50p, 10% around a birthday, 5% on every fifth order.
- **No stored balance.** Each order remembers the points it earned and used. The balance is added up from the orders that
  count, so nothing can get out of step:
  - points earned count once the order is **collected**;
  - points used count from the moment it is ordered;
  - a **cancelled** order counts for nothing: what it earned is gone, what it used is back, and it no longer counts
    towards the fifth order. The same happens to earned points when staff undo "collected".
- **A balance can go below zero**, when someone has already used points from an order that is undone later. Otherwise
  ordering, using the points and cancelling would be free money. New orders fill it up again.
- **Offers are automatic, points are a choice** at checkout, because some people save up. Points go in whole rewards only.
- **The birthday and fifth-order offers don't add up**: the bigger one wins. If they are equal the birthday is kept.
- **Order of calculation**: discount code, then the offer on what is left, then points. Something is always left to pay.
  All of it is shared over the lines before VAT, as in [ADR 0012](0012-discount-codes.md).
- **A birthday counts once in 340 days**, whatever date is in the account, so changing the date doesn't help.
- **One checkout at a time per customer** (a lock on their row), so the same points can't pay for two orders.
- **A placed order keeps** the points it was promised when the rules change.
- The order page, whose link may be shared, says "Rewards", not which one: it could give away a birthday.
- The rules refuse to give back more than half of what people spend, to catch a wrong number.

## Known limits
- **There is no cancel or refund button yet** (backlog 3). When there is, a cancelled order needs nothing extra here.
  A refund of part of an order will need its own rule.
- Messages are only on the site. Sending them needs a provider, approval and the customer's consent.
- Points don't expire. An admin can't correct someone's points by hand, or see all points customers still have.
- Without checked emails, someone can open several accounts for several birthdays.
- Orders made before loyalty was switched on count towards the fifth order, but earned nothing.
