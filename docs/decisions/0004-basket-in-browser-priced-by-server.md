# 0004: The basket lives in the browser; the server decides every price

Date: 10 Dec 2026 (Day 7). Status: accepted for Phase 1.

## Context
FOS-016 asks for one basket across the brands of a kitchen. Customers don't sign in during
Phase 1, a failed payment must keep the basket (AC-03), and a sold-out product must not be
orderable (AC-05). Anything a browser sends can be edited by the customer.

## Decision
- **Storage**: the basket is kept in the customer's browser (`localStorage`, one per kitchen:
  `tessma.basket.v1.<locationSlug>`). It holds product and option ids, quantities and display
  names only: no personal data, nothing on our servers, survives reloads and failed payments.
- **Pricing**: `POST /v1/storefront/:tenantSlug/locations/:locationSlug/basket` (public,
  read-only, nothing stored) re-prices it from the database every time the basket page shows
  it. Prices the browser holds are estimates for the menu screens only; the browser never sends
  a price that is used.
- A line the kitchen can't sell (product gone, brand not trading here, sold out, option
  unavailable or breaking its group's min/max) comes back **with a reason** instead of failing
  the whole request, so the customer sees what changed and can remove it. Checkout is only
  offered when every line is sellable (`canCheckout`). Checkout (Day 8) prices again on the
  server inside the order transaction, so a stale basket page can't place a stale price.
- **VAT**: menu prices include VAT; the VAT inside each line is
  `round(lineTotal × rate / (100% + rate))` in whole pence, summed over the lines.
- Limits: 1–20 of a line, at most 50 lines, each option once (validated by the API).

## Consequences
- No basket tables, no anonymous sessions, no cookies for customers yet.
- A basket doesn't follow the customer to another device. Accounts (Phase 2) can add a server
  copy without changing the pricing endpoint.
- The pricing endpoint is public and unauthenticated; it reads at most 50 products per call.
  Rate limiting for public endpoints is a hosting decision (to agree with the manager).
