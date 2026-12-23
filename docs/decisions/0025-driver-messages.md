# 0025: Messages between a customer and their driver

Date: 23 Dec 2026. Status: accepted for the demo; how long to keep messages is for the manager.

## Context
"I'm outside" and "it's the blue door" should not need a phone call. Drivers have their own page (ADR 0020), customers follow their order on theirs.

## Decision
- **Open only while a driver has the order.** Not before, not when the kitchen sent it out itself, and closed once it is delivered,
  brought back or cancelled. The order row is locked, so nothing is sent halfway through a change.
- **Messages belong to a driver's trip.** If another driver takes the order, both sides start afresh: the first driver may have been given a door code.
- **The customer's page forgets them** when the order arrives, because its link may be shared. It says "Your driver", never a name.
- **Quick replies or up to 300 characters**, on one line. 50 messages each side per trip, because the customer's side needs no sign-in.
- **Sending is safe to repeat**: each message has a key made by the page. A failed one stays in the box and is sent again with the same key.
- **Admins can read them on the order page**, for complaints, and both sides are told so. Kitchen staff can't.
- **For the driver, not the kitchen**: the customer's page says so. Allergies belong with the order (ADR 0021).
- **No service from outside**: they travel with what both pages already ask for every five seconds. The activity log says that a driver
  wrote, not what.

## Known limits
- No notification while the page is closed or the phone is locked: that needs push messages (approval). Calling still works for the driver.
- Anyone with the order's link can read along and write while the driver has it.
- No photos, "read" marks, translation or filter for bad language, and nobody at the kitchen joins in.
- Messages are kept as long as the order. A real shop should delete them after a set time.
