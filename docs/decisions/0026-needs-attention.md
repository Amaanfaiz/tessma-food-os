# 0026: What needs attention

Date: 23 Dec 2026. Status: accepted for the demo.

## Context
Problems were spread over many pages: an admin had to open each one to find a low rating or a refund that failed.

## Decision
- **One list at the top of the Overview**, most urgent first. Each line links to the page where the problem is solved.
- **Worked out each time, not stored.** Nobody ticks lines off: a line goes when its problem is solved, and comes back if it does.

| Line | When | Gone when |
|---|---|---|
| Money owed | Cancelled and paid, but the refund isn't confirmed | It is refunded |
| Brought back | A driver couldn't deliver it | It goes out again, or is cancelled |
| Not accepted | The kitchen has to start by now (its own time to prepare), and the order came in over 5 minutes ago | It is accepted |
| Late delivery | The arrival time has passed | It is delivered |
| Late | Should be ready, still cooking | It is ready |
| Orders off | A kitchen takes no online orders ([ADR 0035](0035-switching-online-orders-off.md)) | They are on again |
| Low rating | 3 of 5 or lower | An admin marks it as dealt with |
| Quote accepted or declined | The customer's answer is the last thing that happened with the enquiry | An admin adds an update or a new quote |
| New enquiry | Nobody has followed it up | An admin does |

- **An order is listed once**, under the most urgent reason.
- **You see what you can act on**: kitchen staff the orders of their own kitchens, admins everything. Drivers have their own page.
- **Five lines of a kind**, then a number. No customer names or contact details: those are on the pages behind the links.
- **The page asks again every 30 seconds** while it is in view. If the list can't be loaded it says so; it never claims that all is well.

## Known limits
- Only seen by who has the page open: no sound, email or phone notification. The kitchen screen sounds an alarm for orders nobody accepts ([ADR 0037](0037-unanswered-orders.md)).
- An order waiting on the counter for a customer who never comes isn't listed; that needs a rule from the kitchen.
- Nobody can put a line off, or give it to a colleague.
