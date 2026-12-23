# 0018: Delivery areas by postcode

Date: 23 Dec 2026. Status: accepted for the demo; areas, fees, minimums and times are for the manager to confirm.

## Context
The business delivers by itself. Before a checkout can take an address, each kitchen needs to say where it delivers, for how
much, and how long it takes. This is the first of four parts: areas, delivery at checkout, drivers, and tracking with a map.

## Decision
- **Areas are lists of postcodes**: a district (`WA14`) or a smaller part of it, a sector (`WA14 1`). Staff know them by heart,
  and it needs no map, no outside service and no cost.
- **The most exact code decides.** `WA14` can cost one fee and `WA14 9` another.
- **A code is in at most one area of a kitchen**, enforced by the database, so there is never a choice of two fees.
- **An area has** a fee, a minimum order, and a shortest and longest time from ordering to the door. Money is whole pence.
- **No areas = no delivery.** Pausing keeps the areas, for a busy evening. Only admins do both; the activity log records it.
- **Checking a postcode is a `POST`**, so it doesn't end up in addresses or logs, and nothing is stored.
- "Paused" is only said to someone we would normally deliver to.

## Known limits
- **Customers can't order delivery yet.** The page says so until the checkout takes an address.
- A postcode area isn't a distance: one side of `WA14` may be much further away. A map service would solve it, with approval.
- Any well-formed postcode is accepted, also one that doesn't exist. Checking needs an address service.
- Delivery has no hours of its own, no free delivery above an amount, and no limit on how many at once.
- Kitchen staff can't pause delivery; to be asked.
