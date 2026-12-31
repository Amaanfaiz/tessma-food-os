# 0038: Offers to everyone who said yes

Date: 30 Dec 2026. Status: accepted for the demo, in test mode: nothing is really sent.

## Context
The automatic messages ([ADR 0029](0029-automatic-messages.md)) go to one customer at a time. For Christmas or New Year an admin wants to
write to everyone at once, with a discount that has its own terms: which kitchen, which hours, until when.

## Decision
Amaan's choices, 30 Dec: everyone who said yes gets it, one shared code, no weekly limit, and the admin decides the time and the terms.

- **An offer is a draft until an admin releases it**, now or at a day and time by the kitchens' clock. A draft shows the message as a
  customer would read it, and how many people get it, by email and by text. With nobody to send to, it can't be released.
- **Everyone who says yes at the moment it goes, once each.** Someone who stopped after it was planned gets nothing. By email if they
  allow it, otherwise by text, never both. The limit of one message in 7 days doesn't hold an offer back, but an automatic message still
  waits 7 days after one.
- **The terms belong to the discount code, and the server checks them.** A code can now be limited to kitchens and to hours of the day,
  beside the days, minimum spend and number of uses of [ADR 0012](0012-discount-codes.md). Hours count when ordering, not for the
  collection time. The basket says why a code doesn't work.
- **The message states those terms by itself**, from the code. An admin can't forget them or promise something else.
- **Never twice.** The messages are written in groups of 500, each complete in itself, and the database allows one per customer and offer.
  After a restart it goes on where it stopped.
- **It can be stopped.** Before it goes it is a draft again. Halfway, the people who already have it keep it.
- **It doesn't go out** if its code doesn't work at that moment, or more than 6 hours late because the server was off. It becomes a draft
  again, so a Christmas offer never arrives on the 27th.

## Known limits
- Nothing is sent. What ADR 0029 lists before really sending also holds here: a provider, verified addresses, an unsubscribe link.
- No push notifications: they need permission from each customer, and a service.
- No groups: always everyone who said yes. No test message to yourself, only the example on the page.
- No decent-hours rule: the admin chose the time, and can choose midnight.
- A shared code can be passed on. How often one customer can use it: [ADR 0039](0039-codes-per-customer.md).
- Hours are the same every day, end before midnight, and there is no choice of weekdays.
- A code that is changed after the offer went out no longer matches the message.
- An offer that became a draft again doesn't warn anyone; its page only says so when the code is the reason.
- With kitchens in more than one time zone, the clock of the first one counts for the time it goes out.
