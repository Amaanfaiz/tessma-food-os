# 0044: Sold out and prices per kitchen

Date: 31 Dec 2026. Status: accepted. Second of three steps for US-02-004, after [ADR 0043](0043-kitchen-managers.md).

## Context
A brand has one menu for all its kitchens. If one kitchen ran out of chicken, only an admin could mark it sold
out, and then no kitchen could sell it. Kitchens also could not have their own prices, though rents and rivals differ.

## Decision
- **Sold out per kitchen, at once.** A manager or admin does it (`kitchen_sold_out`: a row means sold out there).
  Sold out for the whole brand, by an admin, still counts everywhere.
- **A price per kitchen, asked by its manager and approved by an admin** (`kitchen_prices`). Without one, the
  kitchen uses the brand's price and follows it. A price of null means: back to the brand's.
- **An approved price starts the next morning** (decided 31 Dec): on the kitchen's next calendar day, by its own
  clock. A kitchen closes by midnight, so a price never changes while it is open. An admin's own price starts then
  too, but needs nobody's yes.
- **No job at midnight.** Each read takes the newest approved price whose first day has come.
- **One place decides:** `kitchenMenu()` is used by the menus, the basket, the checkout, the till and the tables, so
  they can't disagree. Orders keep the price they were placed at. A checkout with yesterday's total is
  refused, and the customer sees the new one first.
- **One open question per dish and kitchen** (a partial unique index). Asking again replaces it, and the manager can take it back.
- Prices are never deleted: the table is the history. Every step is in the activity log.

## Known limits
- The price of an option (a large one, extra cheese) and whether it is sold out are the same in all kitchens.
- Kitchen staff can't mark a dish sold out; a manager or admin does.
- A dish stays sold out until somebody puts it back: it does not come back by itself the next day.
- A new brand price, by an admin on the brand's menu, still starts at once.
- Nobody gets a message about a request: admins see it under "Needs attention", managers on the dish.
