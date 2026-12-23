# 0013: Customer feedback

Date: 22 Dec 2026. Status: accepted.

## Context
The blueprint wants customer feedback, and says that requests for reviews must not be aimed only at customers
who are already happy.

## Decision
- **Every customer gets the same question**, on their order page, as soon as the order is collected: 1 to 5, and a
  comment if they want. The thank-you is the same for every answer.
- **Private.** Only admins see it. Nothing is published or sent to a review site.
- **One rating per order, and it can't be changed.** Sending the same again is harmless. The order page then only
  says that feedback was sent, not what it said, because that link may be shared.
- **Ratings of 3 or lower wait in a list** until an admin marks them as dealt with, with a note if they want. The
  first admin to do so counts, so nobody overwrites a colleague. The audit log doesn't hold the note.

## Known limits
- Whoever has the order link can rate it: there is no customer account.
- Customers aren't reminded. That needs an email or SMS provider, and their consent.
- Nobody is told about a bad rating: admins have to look.
- Comments may contain personal data. How long to keep them isn't decided (backlog 7).
- No reply to the customer, refund or trend over time yet.
