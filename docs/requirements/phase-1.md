# Phase 1 requirements review

Source: *Tessma Food OS V1.0* master blueprint (internal document, not stored in this repo),
§44 Phase 1 and §49 "First two weeks of development". Reviewed on Day 1, 10 Dec 2026.

## Goal

An **end-to-end working demonstration from ordering through to kitchen acceptance** (§44):
a customer browses several brands, builds one basket, checks out with a **test** payment, and
the order appears in central order management and on a kitchen display, where staff accept it.

This is an aggressive prototype. Production readiness is assessed separately (§49).

## In scope (P0 modules touched in Phase 1)

| Module | Phase 1 slice | Day |
|---|---|---|
| FOS-001 Multi-tenant foundation | Every record carries a tenant; queries are tenant-scoped from day one | 2, 4 |
| FOS-002/003/004 Company, brand, location | Admin can create and edit them; seed: 1 tenant, 1 company, 4 brands, 1 location | 4 |
| FOS-012 Menu catalogue | Categories and products per brand, availability on/off | 5 |
| FOS-013 Variants and modifiers | Sizes and add-ons with price deltas | 5, 7 |
| FOS-014 Pricing and tax | Prices in pence (integers); tax rate is configuration, never hard-coded | 5, 8 |
| FOS-015 Allergens | Allergens shown before purchase; edits only by an admin | 5 |
| FOS-011/017 Storefront, multi-brand ordering | Customer site lists brands and menus | 6 |
| FOS-016 Basket | One basket across brands; each line keeps its brand | 7 |
| FOS-018/019 Checkout, payments | Test-mode payment only; card details never touch our servers | 8 |
| FOS-020 Central order management | Orders list with status history | 9 |
| FOS-032/033 Kitchen display, stations | Lines routed to stations; staff accept / start / ready | 9 |
| FOS-005/006/008 Identity, roles, audit | Basic staff sign-in, admin vs kitchen role, audit of status changes | 4, 9 |

## Out of scope for Phase 1

Production payments, CRM, loyalty, marketing automation, EPOS, delivery and dispatch,
reservations, catering, inventory, workforce, AI agents, SaaS billing, franchise, marketplace
integrations. These follow in later phases (§44).

## Rules that apply from day one (non-negotiable)

1. **Tenant isolation**: a user can never read or change another tenant's data (§40, §48).
2. **No hard-coding** of prices, tax rates, brand identities or location rules (§47).
3. **Synthetic data only**; no real customers, credentials or card numbers (§47).
4. **Validate on the server**; the UI only gives fast feedback.
5. **No duplicate orders or charges** on retry: idempotency keys on checkout (§41, §53).
6. **Orders keep the price and product details at the time of purchase** (§39).
7. **Allergen information is never invented**, by people or AI (§11, §26).
8. **Accessibility: WCAG 2.2 AA** (§41).
9. A feature is done only when it is **functional, tested, documented, secure and reviewed** (§46, §47).

## Phase 1 acceptance tests (from §48)

| ID | Scenario | Pass when |
|---|---|---|
| AC-01 | New customer places an order | Order stored with lines, totals and status `placed` |
| AC-02 | Order with items from several brands | Each line allocated to the right brand and station |
| AC-03 | Test payment fails | No order is accepted; basket kept |
| AC-04 | Customer retries checkout | Exactly one order and one charge |
| AC-05 | Product made unavailable | It can no longer be added or checked out |
| AC-06 | Kitchen receives an order | The right stations show it within 2 s of refresh/push |
| AC-07 | User requests another tenant's records | 404/403, nothing leaked |
| AC-08 | Order history after a price change | Old order still shows the old price |

## Open questions for the manager

1. Payment provider for test mode (the spec suggests Stripe): needs an account. **Approval needed.**
   **Interim (Day 8):** a simulated payment with no card fields
   ([ADR 0005](../decisions/0005-checkout-slots-and-simulated-payment.md)).
2. Hosting for a preview link (the daily report asks for one, §50). **Approval needed.**
3. Real brand logos and menus: until supplied, synthetic placeholders are used.
4. Identity provider for staff sign-in (spec: OIDC-compatible) or a simple local login for Phase 1?
   **Interim (Day 4):** local accounts with server-side sessions, built so an OIDC provider can
   replace them ([ADR 0003](../decisions/0003-staff-sign-in.md)). To confirm with the manager.
5. The real kitchen stations, which dishes each one cooks, and the steps of an order.
   **Interim (Day 9):** four example stations that admins can edit, and accepted → preparing → ready →
   collected ([ADR 0006](../decisions/0006-stations-and-kitchen-display.md)).
