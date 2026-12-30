# 0036: Times that follow how busy the kitchen is

Date: 30 Dec 2026. Status: accepted for the demo.

## Context
Every order was promised the same preparation time, however many were waiting. A late order only said "longer than planned", without a
new time ([ADR 0034](0034-order-step-times.md)). The manager asked for times that follow the open orders (US-07-005).

## Decision
Amaan's choices, 30 Dec: a rule now and learning later; a promise stays until it will be missed; staff can change both one order and all new ones.

- **A rule per kitchen**, on the opening hours page: every so many open orders add so many minutes. Off until an admin fills it in. The
  example kitchens use 3 orders and 5 minutes, which are made-up numbers.
- **Open orders are those placed, accepted or being cooked, from every channel**, due within two hours of now. An order for tomorrow, or an
  old one nobody finished, doesn't slow today down. The rule adds two hours at most.
- **It counts from now, not from opening**: today's queue doesn't push back tomorrow's first collection time.
- **The checkout forgives one step of the rule.** An order that came in while someone was paying must not take their time away.
- **Staff can add 10, 20 or 30 minutes to all new orders.** It ends by itself after an hour. Orders already taken keep their time.
- **Staff can give one order another time**, from its three dots, until it is cooked. The first promise is kept in `promised_at`, and the
  minutes count from it, so a double tap changes nothing. `collection_at` moves, so the kitchen, the driver and the warnings follow.
- **A missed promise moves by itself**, ten minutes at a time, only on the customer's page. After half an hour the page gives no time any more:
  a fourth guess would help nobody. The customer always sees the first time too, and that the kitchen is busy.
- **A delivery arrives as much later as the kitchen was late**, and doesn't jump back once it is cooked.

## Learning later
The history of each order already has when it was accepted and when it was ready. With real orders the system can compare those with
the rule and suggest better numbers. Example orders can't teach it anything, so this waits until a kitchen is live.

## Known limits
- Every order counts the same, large or small, and so does every station.
- The customer sees a new time on the order's page only. No text message or email is sent.
- Guests at a table and phone customers have no page, so staff have to tell them.
