# 0007: A limit on orders per collection time

Date: 22 Dec 2026. Status: accepted. First part of FOS-053 (basic kitchen capacity controls).

## Context
Any number of customers could choose the same collection time, so a busy time could be overbooked.

## Decision
- **One optional number per kitchen**: the most orders for one collection time. Empty means no limit,
  which is how every existing kitchen starts. Admins change it with the opening hours, and it is audited.
- **It counts orders, not dishes.** That is simple to explain and to set. Cooking time per dish needs
  real kitchen data, which we don't have.
- **What takes a place**: every order for that time except cancelled ones. A declined payment gives its
  place back. An unfinished payment keeps its place for 15 minutes, so abandoned checkouts can't fill a kitchen.
- **Full times are hidden** from the list, and checked again when the order is placed. Someone who was too
  late gets the existing `slot_unavailable` answer, before anything is charged.
- **No overbooking when many order at once**: checkout locks the kitchen's row before counting, and
  keeps the lock until the order is stored. Orders at one kitchen are stored one after another; payment
  happens after the lock is released.
- **Repeating a checkout still works** when the time is full (AC-04): the lock is followed by a check for
  the same idempotency key, so a repeat joins its own order instead of being told the time is full.

## Consequences
- Lowering the limit never cancels orders already taken; the time is just full.
- If the slot length changes, earlier orders count towards the new slot they fall inside.

## Known limits
- If a payment is confirmed after its 15 minutes, the order is kept, so a time can go over by one. With a
  real provider the customer may already have paid, and refusing them would be worse.
- One number for the whole kitchen: not per station, per day or per dish.
