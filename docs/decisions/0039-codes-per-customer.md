# 0039: How often one customer can use a code

Date: 31 Dec 2026. Status: accepted.

## Context
A code could be limited to a number of orders in total ([ADR 0012](0012-discount-codes.md)), but one person could use it every time.
Offers now go to everyone at once ([ADR 0038](0038-bulk-offers.md)), so that costs more.

## Decision
Amaan's choices, 31 Dec: customers must sign in, the admin chooses how often, and new codes start with once.

- **Once, a number of times (up to 100), or as often as they like.** The form starts with once. Codes that existed keep no limit.
- **A code with such a limit needs an account.** A phone number would let guests use it too, but another number gets around it. Offers only
  go to people with an account. A guest reads "Sign in to use this code", with a button that brings them back to their basket, and can
  still order at the full price.
- **The server counts, at checkout too.** Two orders at the same moment wait for each other, as for the last use in total.
- **What counts as a use** is the same as for the total: a paid order, and one being paid for a few minutes. A declined payment or a
  cancelled order gives the use back.
- **The offer message says it**, with the other terms.

## Known limits
- Someone can make a second account with another email address, or delete theirs and join again.
- Guests can find out that such a code exists.
- Staff can't use a code for a customer at the till.
