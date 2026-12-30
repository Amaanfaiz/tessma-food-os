# 0034: The time of each step, and what to expect

Date: 30 Dec 2026. Status: accepted for the demo.

## Context
The customer saw which step their order was at, but not since when, nor when it would be ready. The demo feedback asked for a time at each step.

## Decision
- **The times come from the order's history** (`order_status_events`), which already stored them. Nothing new is stored.
- **An undone step loses its time**, with every step after it. Doing it again gives the new time. A step that was skipped has none.
- **By the server's clock, shown in the kitchen's time zone**, so a phone with a wrong clock makes no difference. A step on another day than the
  order is for shows its date too.
- **The last step says "around 18:30"**: the time we promised at checkout. Once it has passed the page says it takes longer than planned, instead
  of showing a time that can't be true.
- **Never who did a step**: the link may be shared.

## Known limits
- The estimate is the promised time. It doesn't follow how busy the kitchen is yet (US-07-005).
- When it is late, no new time is given. The kitchen can write one ([ADR 0033](0033-kitchen-order-menu.md)).
