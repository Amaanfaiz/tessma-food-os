# 0024: Catering quotes

Date: 23 Dec 2026. Status: accepted for the demo; real packages, prices, deposit, cancellation terms and the VAT rate are for the manager.

## Context
An enquiry ([ADR 0011](0011-catering-enquiries.md)) needs an answer with a price, which the customer can accept.

## Decision
- **A quote is one package plus extras.** Admins manage both: a price per guest with a minimum number of guests, extras per guest, and
  extras with one price. Prices include VAT, as on the menus. All of them, the deposit, the days to answer and the VAT rate are data.
- **The API adds everything up**, also for the live price on the admin's screen. Making a quote sends the total that was shown; if
  prices changed meanwhile, nothing is made (409).
- **A quote never changes.** It copies its lines, prices, VAT and deposit. A change means a new version, and only the newest version
  can be answered. The version number is sent along, so pressing twice or two admins at once can't make two.
- **A private link, no account.** The link holds 256 random bits. We store them, not a hash, so that an admin can copy the link again.
  The page shows the event, place and prices, but no name, contact details, dietary needs or staff names. Search engines are told to
  stay away, and the address isn't passed on to other sites.
- **The customer's answer is final here.** Accepting sets the enquiry to Going ahead; declining leaves it open for a new version.
  The history shows it was the customer. An enquiry has at most one accepted quote; the database insists on it.
- **Where a quote stands is worked out**, not stored: replaced, accepted, declined, closed (enquiry finished), expired or open. The last day
  is by the kitchen's clock, and never after the event. A replaced or closed quote shows no prices.
- **Making a version, answering and changing the status share one lock** on the enquiry, so an old price can't be accepted halfway.
- **Not an order and not a sale**: nothing is paid, reserved or counted in the sales report.

## Known limits
- Staff send the link themselves, and nobody is told about an answer: both need an email or SMS service (approval).
- Anyone with the link can answer, staff included. There is no signature, contract or PDF.
- The deposit is only shown. Taking it needs a real payment provider.
- No own prices or wording per quote, no quantity other than the guests, one VAT rate for everything, no equipment, staff or transport.
- The date, place and dietary needs of an enquiry can't be edited; write changes in the message or a note.
- An accepted quote can't be replaced. If it is called off, the customer sends a new enquiry.
