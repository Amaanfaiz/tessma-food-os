# 0035: Switching online orders off

Date: 30 Dec 2026. Status: accepted for the demo.

## Context
When the kitchen has more than it can cook, staff could only accept orders more slowly ([ADR 0032](0032-accepting-automatically.md)).
The manager asked for a way to stop new orders, like Uber Eats has.

## Decision
- **One switch per kitchen, on at first.** Off means: no new online orders, to collect, to deliver or for a later time.
- **Off for 20 minutes, for 1 hour, or until someone switches it on.** A pause ends by itself, by the server's clock, so nobody has to
  remember it. It takes two taps to switch off, so a wrong tap does nothing.
- **What goes on:** orders that were already placed, and the till, phone and tables. Staff see those guests themselves.
- **Customers still see the menus and keep their basket.** The pages say that the kitchen takes no orders right now, and after what time to
  try again. They don't say why. We don't say "opens at 18:20", because the kitchen may have closed by then.
- **The checkout refuses it on the server** (409 `orders_off`), before anything is charged. A checkout whose order already exists goes on when it
  is sent again, so nobody pays without getting an order.
- **Admins and that kitchen's own staff may switch it.** The activity log says who did.
- **It is hard to forget**: red on the kitchen's screen, and a line under "Needs attention" on the Overview for as long as it is off.

## Known limits
- A person decides. The kitchen doesn't switch itself off when it gets busy.
- It is for the whole kitchen, not for one brand; for one dish there is "sold out".
- A menu that is already open on a customer's phone says it only after the next page. The checkout always checks.
