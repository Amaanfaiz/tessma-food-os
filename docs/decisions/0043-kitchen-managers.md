# 0043: Kitchen managers

Date: 31 Dec 2026. Status: accepted. First of three steps for US-02-004.

## Context
Admins see every kitchen, and kitchen staff can change almost nothing. So every holiday, new driver and bad
rating of every kitchen waits for an admin, who can't watch them all.

## Decision
- **A new role, `manager`, for one or more kitchens** (`staff_locations`, like the other roles). They run those
  kitchens and see nothing of the others: another kitchen answers 404, as if it didn't exist.
- **In their own kitchens they do at once, without asking:** opening hours, holidays, online orders, automatic
  accepting, pausing delivery, stations and tables. They see its sales, ratings, messages to drivers and what needs attention.
- **They hire for their kitchens:** kitchen staff and drivers only. Only an admin makes managers and admins.
- **Someone who also works elsewhere** is shown but can't be changed or given a new password by the manager:
  that account opens somebody else's kitchen too. The manager isn't told which one.
- **Prices wait for an admin** (decided 31 Dec). Delivery fees and minimum orders are prices, so delivery areas
  stay with the admin.
- **Not theirs:** menus, brands, discounts, loyalty, marketing, customers, catering and the activity log. They
  belong to the whole business.
- **Everything is in the activity log**, and an admin gets from someone's Team page to what that person changed.
- **A test lists every route a manager is refused**, so a new route has to be decided on.

## Consequences
- A route without a `:locationId` in its address must check the kitchen itself, with `auth.locationIds` or `ownOrders(auth)`.
- Account changes look up the manager's role and kitchens again when it is their turn, so one that was just taken away no longer counts.

## Known limits
- "Sold out" and prices are the same in all kitchens of a brand, so managers can't change them yet.
  Done since: [ADR 0044](0044-dishes-per-kitchen.md).
- A manager of one brand in one kitchen comes after that. Done since: [ADR 0045](0045-brand-sub-managers.md).
- "This email already has an account" tells a manager that the address is in use.
