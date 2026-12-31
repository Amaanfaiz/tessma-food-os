# 0012: Discount codes

Date: 22 Dec 2026. Status: accepted.

## Context
The blueprint wants a promotions engine: percentages, fixed amounts, bundles, happy hours, rules per brand,
branch, product, customer and channel. This is the first part: a code that customers type in their basket.

## Decision
- **A code takes off a percentage (1 to 99) or a fixed amount**, for the whole basket. It has a first day, and if
  wanted a last day, a minimum spend and a number of orders that may use it. One code per order.
- **The server decides.** The browser sends the code, never an amount. Checkout works the price out again, and
  orders nothing if the total isn't the one the customer saw.
- **A code that doesn't work never stops an order.** The basket shows the full price and the reason.
- **The discount is shared over the dishes by price**, to the penny, and stored on each order line. VAT is worked
  out on what is left of each dish, and the sales per brand still add up to what customers paid.
- **Something is always left to pay.** A payment provider can't take £0. So a fixed amount needs a higher minimum
  spend, and percentages are rounded down.
- **The last use can't go to two people**: checkouts with the same code wait for each other. An unfinished payment
  holds its use as long as it holds its collection time (ADR 0007); a declined one gives it back.
- **Days follow the kitchen's calendar.** A code that hasn't started looks like one that doesn't exist, so nobody
  can find next week's offer by trying.
- **An order keeps its own copy** of the code and the amount. Changing a code later changes no past order. The code
  itself can't be changed, and there is no delete: it is switched off.
- **Admins only**, with an audit event for each change.

## Known limits
- No limit per customer: guests have no account, so one person can use a code many times. Since 31 Dec there is one ([ADR 0039](0039-codes-per-customer.md)).
- Codes can be guessed until the public endpoints have rate limiting (backlog 4). Set a number of uses.
- No approval step. The blueprint wants a manager's approval for big discounts; now any admin can create one.
- No automatic offers, and no rules per brand, kitchen, dish or time of day.
- The VAT treatment needs an accountant's check, like all VAT here, before real sales.
