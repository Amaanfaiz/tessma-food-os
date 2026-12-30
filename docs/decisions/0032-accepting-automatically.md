# 0032: Accepting orders by hand or automatically

Date: 29 Dec 2026. Status: accepted for the demo.

## Context
After the demo the manager asked for both ways. Staff had to accept every order with a tap, also on a quiet day.

## Decision
- **One switch per kitchen, off at first.** On: a new order is accepted as soon as it is paid. Off: staff accept each order themselves.
- **A person decides, never the system.** It doesn't switch itself off when it gets busy: staff see things that the app can't, such as
  a shop full of guests. They can switch as often as they want.
- **Admins and that kitchen's own staff may switch it**, on the kitchen's screen or (admins) the location's page. The activity log says who did.
- **An order with an allergy always waits for a person** ([ADR 0021](0021-customer-notes-and-allergies.md)), also when the switch is on.
- **It counts for every new order**: online, till, phone and table. An order that was already waiting stays with the staff.
- **It happens in the same step as placing the order**, so an order is never half accepted, and the history says "Automatic".
- **The kitchen's screen rings for an order that was accepted automatically**, because nobody has to look at it first.

## Known limits
- While it is on, the kitchen can get more than it can cook. The most orders per collection time ([ADR 0007](0007-orders-per-collection-time.md))
  still holds for online orders, and staff can switch to accepting by hand.
- Accepting by hand slows orders down but doesn't stop them. To stop them, switch online orders off
  ([ADR 0035](0035-switching-online-orders-off.md)).
- An allergy written only in a dish's note is not recognised, so that order is accepted. The checkout ticks the allergy box when a note
  mentions one; a customer can untick it.
