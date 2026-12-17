# Phase 1 acceptance report

Date: 15 Dec 2026 (Day 10). The scenarios come from [the requirements](phase-1.md). "Passed" means the
automated tests named here pass in `npm run check` (CI runs the same steps), with synthetic data and a
**simulated** payment.

**Result: all eight scenarios pass for the prototype.** This is not a production sign-off: see
"Not covered" below and [the backlog](../backlog.md).

| ID | Scenario | Result | Proof |
|---|---|---|---|
| AC-01 | New customer places an order | Passed | `checkout`: stored with lines, totals, payment, `placed`. `journey` |
| AC-02 | Several brands: right brand and station | Passed | `checkout` (brand per line), `orders` (station per line), `journey` |
| AC-03 | Test payment fails | Passed | `checkout`: order `cancelled`, never on the kitchen board (`orders`). Basket kept: `CheckoutView` |
| AC-04 | Customer retries checkout | Passed | `checkout`: repeated, ten at once, and after a provider failure: one order, one charge |
| AC-05 | Product made unavailable | Passed | `storefront` (basket), `checkout` (sold out after the basket was shown), `journey` |
| AC-06 | Kitchen shows the order within 2 s | Passed, see note | `orders` (on the board at once), `KitchenDisplay` (shows by itself). Measured: 0.2 to 1.1 s |
| AC-07 | Another tenant's records | Passed | Cross-tenant tests for brands, menus, locations, checkout, stations and orders, also in the database |
| AC-08 | Order history after a price change | Passed | `checkout`, `journey`: old order keeps its name and prices |

- API tests are in `apps/api/test/<name>.e2e-spec.ts`. `CheckoutView` and `KitchenDisplay` are
  component tests beside their components in `apps/web/src/components`.
- `journey.e2e-spec.ts` is the whole story in one test: an admin sets up an empty kitchen, a customer
  orders from two brands, the kitchen cooks it and hands it over.
- Added 16 Dec: `apps/web/e2e/journey.spec.ts` clicks through the demo in real Chrome, with the customer and
  the kitchen in separate windows. It runs in `npm run check` and CI.
- **Note on AC-06**: measured with eight orders, one screen, everything on one computer. A real
  network adds its own delay, so measure again once the app is hosted.

## Checked by hand in the browser
The journey in [the demo script](../demo.md) (15 Dec): two brands in one basket, a declined payment,
an approved one, the kitchen's steps, the customer's page after a reload, and a dish selling out on the
menu. On Day 9 also: losing the connection, and a phone-sized kitchen display.

## Not covered
- The browser test runs in Chrome only, at one window size. Other browsers and real phones aren't tested.
- No load test, no security test by someone else, no accessibility test with a screen reader or by
  people with disabilities. Screens are built to WCAG 2.2 AA, but that isn't verified independently.
- No real payment provider, hosting, real menus or real customers.
