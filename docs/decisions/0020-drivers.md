# 0020: Drivers

Date: 23 Dec 2026. Status: accepted for the demo; the working rules are for the manager to confirm.

## Context
Customers can order a delivery (ADR 0019) and the business delivers itself, but only the kitchen could mark an order as sent
out or delivered. Third of four parts; tracking and a map come last.

## Decision
- **A third staff role, `driver`**, made on the Team page like the others, with one or more kitchens. They sign in on the same page
  and get one screen: Deliveries.
- **Refused by default.** The other roles may call any staff route that doesn't name roles. A driver may only call routes that name
  `driver`, and those about their own account. A test asks every route the API has, so a new one can't be forgotten.
- **Drivers choose.** Cooked deliveries of their kitchens are listed, and the first to take one has it. The order row is locked, so
  two drivers can't both get it. One driver may have several.
- **Customer details come and go with the order.** Before taking it, a driver sees the first half of the postcode only. Name, phone
  and address are sent only while they have it: not after it is delivered or brought back, and not once they are signed out.
- **Couldn't deliver** needs a reason and puts the order back to `ready` without a driver. The kitchen sees the reason and decides:
  send it again, or cancel and refund. "Took it by mistake" shows nothing to the kitchen.
- **The kitchen's own buttons still work**, for a dead phone or someone without an account. Taking back "Sent out" also takes the
  order from its driver.
- **A cancelled order doesn't just vanish**: the driver who had it is told for an hour.
- **The map is a plain link** to Google Maps with the address, no name or phone. No key, account or cost, and nothing is sent until
  the driver presses it.
- The database refuses a driver on an order that is in the kitchen or will be collected.

## Known limits
- Google gets the address when a driver opens the map. Mention that in the privacy notice before real customers.
- The page asks every five seconds while it is open. There is no push message, so a driver has to look.
- No proof of delivery (photo or code), working hours, pay, or limit on how many orders one driver takes.
- Once the kitchen has pressed "Sent out", a driver can't take the order until the kitchen takes that back.
- Who brought an order back is in its history; the reason stays in the activity log only, once it goes out again.
