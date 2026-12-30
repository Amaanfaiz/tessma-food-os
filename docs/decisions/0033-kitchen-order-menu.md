# 0033: Three dots on each order, and messages from the kitchen

Date: 29 Dec 2026. Status: accepted for the demo.

## Context
An "Undo" bar floated over the bottom of the kitchen's screen, on top of the orders. People who meant to press "Collected" pressed "Undo".
"Details or cancel" sat right under the big button too. The kitchen also had no way to tell a customer that food is late.

## Decision
- **Only the next step is a big button.** Undo, message, details and cancel are behind three dots in the corner of the order, far from it.
- **Undo is per order**: the last tap on that order at this screen. The API's rules for it stay the same ([ADR 0006](0006-stations-and-kitchen-display.md)).
- **An order that was handed over is gone from the screen**, so "Handed over (n)" at the top brings it back, for 15 minutes.
- **"Cancel the order…" opens the order's page** with the question for a reason. One tap never cancels.
- **The kitchen can write to the customer of an online order**: a ready sentence or up to 300 characters, 20 per order. It shows on the
  customer's order page within seconds, and goes from it when the order is finished, because the link may be shared.
- **One way.** The customer's page says who wrote. Messages with a driver ([ADR 0025](0025-driver-messages.md)) stay separate, and the kitchen can't read those.
- **The activity log says that the kitchen wrote, not what.**

## Known limits
- The customer only sees it while their page is open: no notification, text or email yet (needs approval).
- They can't answer, and there is no phone number of the kitchen on the page yet.
- After reloading the kitchen's screen, earlier taps can't be undone from it.
- No filter for bad language. Messages are kept as long as the order.
