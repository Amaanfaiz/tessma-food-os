# API conventions

Every endpoint follows these rules. They are enforced by shared code in `apps/api/src/setup.ts`,
`src/common/` and `src/auth/`, and checked by the e2e tests.

## URLs
- Business endpoints are versioned: `/v1/...`. `GET /health` is unversioned (for hosting checks).
- Plural nouns, kebab-case, ids as path segments: `/v1/brands/:brandId`, later
  `/v1/brands/:brandId/products`.
- Interactive docs: `http://localhost:4000/docs` (OpenAPI JSON at `/docs-json`).

## Sign-in, roles and tenant ([ADR 0003](../decisions/0003-staff-sign-in.md))
- `POST /v1/auth/sign-in` with `{ email, password }` returns `{ data: { token, expiresAt, user } }`.
  Send the token on every other request: `Authorization: Bearer <token>`. `POST /v1/auth/sign-out`
  ends it; `GET /v1/auth/me` returns the user and their organisation.
- `POST /v1/auth/change-password` with `{ currentPassword, newPassword }` (204). Someone with a temporary
  password gets `403 password_change_required` everywhere else, except on routes marked `@TemporaryPasswordOk()`.
- **Secure by default**: a global guard rejects any request without a live session (`401
  unauthenticated`). Only routes marked `@Public()` skip it (health, sign-in, the storefront).
- **Roles**: `@Roles('admin')` on a route; other roles get `403 forbidden`. Without `@Roles`, admins, managers and kitchen staff may call it;
  a driver only gets routes that name `driver` ([ADR 0020](../decisions/0020-drivers.md)). Reading organisation
  data: any role. Changing it: admin. Moving an order along: any role (ADR 0006).
- **Managers, kitchen staff and drivers only reach their own kitchens** ([ADR 0009](../decisions/0009-staff-accounts-and-kitchen-access.md), [0043](../decisions/0043-kitchen-managers.md)):
  the guard answers 404 on any route with a `:locationId` that isn't theirs, so name that parameter
  `locationId`. Orders have no location in the path: filter them with `ownOrders(auth)`,
  and anything else with `auth.locationIds` (null = all). A new route also goes in the list in `test/managers.e2e-spec.ts`, or managers may use it.
- **The tenant comes from the session**, never from the request: use `@TenantId()` and filter
  every query by it. A record belonging to another tenant is answered exactly like a missing one
  (`404 not_found`), so other businesses' ids can't be probed.

- **A brand sub-manager is refused everywhere except where `@Roles` names them.** Such a route must also keep to `auth.brandId`: no other brand, and no figure that includes one ([ADR 0045](../decisions/0045-brand-sub-managers.md)).
- **Never read a price or "available" straight from `products` for a customer or an order**: use `kitchenMenu()`, which knows what differs at that kitchen ([ADR 0044](../decisions/0044-dishes-per-kitchen.md)).

## Responses
- Success: `{ "data": ... }` (an object or an array). Lists are sorted by a documented field.
  Pagination (`?cursor=&limit=`) is added when a list can grow large.
- Tenant ids and internal fields are never returned.
- JSON field names are camelCase; dates are ISO 8601 UTC strings; money is integer pence with
  the field name ending in `Pence`.

## Errors
Always this shape, whatever went wrong:

```json
{ "error": { "code": "validation_failed", "message": "Some values are not valid.",
             "details": [{ "path": "name", "message": "Required." }] } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `validation_failed` | Input fails its Zod schema (`details` lists each problem) |
| 401 | `unauthenticated` | No token, or the session is unknown, expired, signed out or the account is deactivated |
| 401 | `invalid_credentials` | Sign-in failed (same answer for a wrong password and an unknown email) |
| 403 | `forbidden` | Signed in, but the role may not do this |
| 403 | `password_change_required` | Signed in with a temporary password: choose your own first |
| 404 | `not_found` | Unknown route, or a record that doesn't exist **for this tenant** |
| 409 | `conflict` | A unique value is already used (e.g. a brand slug), or a checkout key is in use for different details |
| 409 | `basket_changed` | Checkout: the total or an item changed since the customer saw it |
| 409 | `slot_unavailable` | Checkout: the time is no longer offered |
| 409 | `orders_off` | Checkout: the kitchen takes no online orders right now |
| 409 | `allergies_unread` | Accepting an order with an allergy without `allergiesRead: true` |
| 409 | `delivery_unavailable` | Checkout: we can't deliver this there now; the message says why |
| 409 | `already_ordered` | Checkout: this key already placed a different order (`details` has its `orderId`) |
| 409 | `table_changed` | A table: other guests are there now, or its total is another one than the waiter saw |
| 402 | `payment_failed` | Checkout: the payment was declined; nothing was ordered |
| 429 | `too_many_attempts` | 5 failed sign-ins for one email, or 5 wrong current passwords, in 15 minutes |
| 502 | `payment_unavailable` | Checkout: the provider didn't answer; retry with the same key |
| 500 | `internal_error` | Anything unexpected. Logged on the server; no internals in the response |

Clients switch on `code`, never on `message` (messages may be reworded).

## Validation
- Declare a Zod schema on the parameter: `@Param('brandId', { schema: z.uuid() })`,
  `@Body({ schema: createBrandSchema })`. The global pipe validates and reports errors.
- The server is always the authority; client-side checks are only for fast feedback.

## Staff accounts ([ADR 0009](../decisions/0009-staff-accounts-and-kitchen-access.md))
Admins, and managers for the kitchen staff and drivers of their own kitchens (`canChange: false` = also works elsewhere): `GET /v1/staff`, `GET /v1/staff/:staffId`, `POST /v1/staff` with `{ name, email, role,
locationIds }`, `PUT /v1/staff/:staffId` with `{ name, role, isActive, locationIds }`, `POST
/v1/staff/:staffId/reset-password`. Creating and resetting answer `{ staff, temporaryPassword }`, the only time it is shown.

## Sales report ([ADR 0010](../decisions/0010-sales-figures-from-orders.md))
Admins, and managers for their own kitchens: `GET /v1/reports/sales?days=1|7|28|91&locationId=` → totals, the period to compare with, and sales per
day, brand, kitchen and best-selling dish. Orders count once paid, on the day they were placed.

## Customer feedback ([ADR 0013](../decisions/0013-customer-feedback.md))
Public: `POST /v1/storefront/:tenantSlug/orders/:orderId/feedback` with `{ rating, comment }`, once the order is
collected. Admins, and managers for their own kitchens: `GET /v1/feedback?view=attention|all`, `POST /v1/feedback/:feedbackId/handled` with `{ note }`.

## Discount codes ([ADR 0012](../decisions/0012-discount-codes.md))
Admins only: `GET` and `POST /v1/discounts`, `GET` and `PUT /v1/discounts/:discountId`. For customers, the basket
and checkout requests take an optional `discountCode`. The priced basket answers with `discount: { code, problem }`,
`discountPence` and `totalPence`, which is what checkout expects as `expectedTotalPence`. A code that can't be used
is a `problem` in a normal answer, not an error.

## Catering enquiries ([ADR 0011](../decisions/0011-catering-enquiries.md))
Public: `POST /v1/storefront/:tenantSlug/catering-enquiries` → `{ reference }`; repeating it with the same
`idempotencyKey` answers with the same reference. Admins only: `GET /v1/catering-enquiries?view=open|closed`,
`GET /v1/catering-enquiries/:enquiryId`, `POST /v1/catering-enquiries/:enquiryId/updates` with `{ status, note }`.

## Menu endpoints (Day 5)
`GET /v1/tax-rates`, `GET /v1/brands/:brandId/menu` (categories → products, option groups → options),
`GET /v1/products/:productId`; admin-only writes: `POST /v1/tax-rates`, `POST /v1/brands/:brandId/categories`,
`PATCH /v1/categories/:id`, `POST /v1/brands/:brandId/products`, `PATCH /v1/products/:id`,
`POST /v1/brands/:brandId/modifier-groups`, `PATCH /v1/modifier-groups/:id`,
`POST /v1/modifier-groups/:id/modifiers`, `PATCH /v1/modifiers/:id`. Full schemas: `/docs`.

## Public storefront endpoints (Day 6)
No sign-in (`@Public()`), read-only, customer-safe fields only (no ids of tenants, tax rates or
brands, no sort orders, no flags). The shop is chosen by its slug in the path; anything inactive,
unlinked or unknown answers 404.
`GET /v1/storefront/:tenantSlug` (active locations with their active brands),
`GET /v1/storefront/:tenantSlug/locations/:locationSlug/popular` (ids of the dishes ordered most there, ADR 0042),
`GET /v1/storefront/:tenantSlug/locations/:locationSlug/brands/:brandSlug/menu`
(categories with products; sold-out products listed with `isAvailable: false`; unavailable
options and empty categories left out).
`POST /v1/storefront/:tenantSlug/locations/:locationSlug/basket` with
`{ lines: [{ productId, optionIds, quantity }] }` → the server's price for each line (with a
`problem` when it can't be sold), the total, the VAT inside it and `canCheckout`. Read-only,
answers 200 (ADR 0004).

## Checkout and collection (Day 8, [ADR 0005](../decisions/0005-checkout-slots-and-simulated-payment.md))
Public: `GET /v1/storefront/:tenantSlug/locations/:locationSlug/collection-slots` (slots as UTC times,
with the location's time zone);
`POST /v1/storefront/:tenantSlug/locations/:locationSlug/orders` with `{ idempotencyKey,
customer: { name, phone }, collectionAt, lines, expectedTotalPence, paymentToken }` → the order, with `bankCheck` if the customer's bank asks first: then send the same again ([ADR 0040](../decisions/0040-stripe-test-payments.md)) (200,
also on a repeat); `GET /v1/storefront/:tenantSlug/orders/:orderId` (no name or phone).
Staff: `GET /v1/locations/:locationId/collection-settings` (any role), `PUT` (admin) with
`{ leadMinutes, slotMinutes, daysAhead, maxOrders, hours: [{ weekday, opens, closes }] }`; weekday 1 = Monday,
`maxOrders: null` = no limit (ADR 0007).
Special days ([ADR 0008](../decisions/0008-special-days.md)): `GET /v1/locations/:locationId/special-days`
(any role, today and later); admin: `PUT …/special-days/:date` with `{ hours: { opens, closes } | null }`
(null = closed all day) and `DELETE …/special-days/:date`. All three answer with the whole list.

## Catering quotes ([ADR 0024](../decisions/0024-catering-quotes.md))
Admins only: `GET /v1/catering-menu` → `{ items, settings }`; `POST …/items` `{ kind, name, description, pricePence, minGuests }` (`kind`:
`package`, `per_guest`, `fixed`); `PUT …/items/:itemId` (no `kind`, plus `isActive`); `PUT …/settings` `{ depositPercent, validDays, vatRateBps }`.
`POST /v1/catering-enquiries/:enquiryId/quotes/preview` `{ guests, packageId, extraIds }` → the price, saving nothing; `POST …/quotes` also takes
`message`, `version` (the number it will get) and `expectedTotalPence` → the enquiry, with `quotes` newest first (409 `conflict` if anything
moved on). Public, by the token in the link: `GET /v1/storefront/:tenantSlug/catering-quotes/:token` → `{ state, business, reference, quote | null }`
and `POST …/answer` `{ answer: accepted | declined }`; the same answer twice is a 200, another one a 409.

## Needs attention ([ADR 0026](../decisions/0026-needs-attention.md))
`GET /v1/attention`, everyone but drivers → `[{ kind, count, items }]`, most urgent first, without empty kinds and with at most five
items each. Orders: `refund`, `brought_back`, `not_accepted`, `late_delivery`, `late`. Kitchens: `orders_off`. Managers and admins also get `low_rating`, admins `quote_answered` and `new_enquiry`.

## Customer accounts ([ADR 0015](../decisions/0015-customer-accounts.md))
Under `/v1/storefront/:tenantSlug/account`. Public: `POST sign-up` `{ name, email, password }` (201) and `POST sign-in`
→ `{ token, expiresAt, customer }`. With the customer's token (`CustomerGuard`; a staff token is a 401): `GET` and `PUT`
`{ name, phone | null, birthday: { day, month } | null }`, `GET orders?cursor=&limit=`, `POST sign-out`,
`POST change-password`, `POST delete` `{ password }`. Basket and checkout take the same token, but don't need it.

Public `GET /v1/storefront/:tenantSlug/perks` → what joining brings, for the sign-up page: `{ pointsPerPound, birthdayPercent | null,
nthOrder: { every, percent } | null }`, or `null` while loyalty is off.

Offers ([ADR 0023](../decisions/0023-customer-list-and-offers.md)): public `GET offer-wording` → `{ version, email, sms }`, the texts next to
the boxes. `sign-up` takes `offers: { version, email, sms }` (left out = no), and the customer's `PUT offers` takes the same. A yes to an
old `version` is a 409 `conflict`. A customer has `offers: { email, sms }`.

Customer list, admins only: `POST /v1/customers/search` `{ view, search, cursor, limit }` (`view`: `all`, `regular`, `new`, `away`, `email`,
`sms`) → `{ customers, nextCursor, rules }`; `GET /v1/customers/:customerId`; `POST /v1/customers/:customerId/stop-offers` `{ channel }`.

Automatic messages ([ADR 0029](../decisions/0029-automatic-messages.md)), admins only: `GET /v1/marketing` → `{ rules, limits }`;
`PUT /v1/marketing/rules/:kind` (`welcome`, `birthday` or `away`) `{ isActive, days, subject, text, discountId }`; `POST /v1/marketing/run` →
`{ prepared }`; `GET /v1/marketing/messages?cursor=` → `{ messages, nextCursor }`, without name and words for a birthday. Nothing is sent.

Offers to everyone who said yes ([ADR 0038](../decisions/0038-bulk-offers.md)), admins only: `GET` and `POST /v1/marketing/campaigns`, `GET` and
`PUT /v1/marketing/campaigns/:campaignId` `{ subject, text, discountId }`; `POST …/release` `{ at: { day, time } }`, or `{ at: null }` for now;
`POST …/stop`. Only a draft can change (409). A discount takes `hours` (`{ from, until }` or `null`) and `locationIds` (empty = all). `maxUsesPerCustomer`
(`null` = no limit) needs an account: a guest's basket answers with `needsAccount: true` ([ADR 0039](../decisions/0039-codes-per-customer.md)).

Loyalty ([ADR 0016](../decisions/0016-loyalty.md)): admins `GET` and `PUT /v1/loyalty`; the customer `GET rewards` (null = no loyalty
here). `usePoints: true` in the basket and checkout uses as many points as possible. A priced basket has `offer`, `points` and
`pointsToEarn`.

## Stations, orders and the kitchen display (Day 9, [ADR 0006](../decisions/0006-stations-and-kitchen-display.md))
- Stations: `GET /v1/locations/:locationId/stations` (with the menu categories and who cooks them);
  admin-only `POST /v1/locations/:locationId/stations`, `PATCH /v1/stations/:stationId`,
  `PUT /v1/locations/:locationId/station-routes` with `{ routes: [{ categoryId, stationId }] }`.
- Orders: `GET /v1/orders?view=open|closed|unpaid&locationId=&cursor=&limit=` → `{ orders, nextCursor }`
  (open: soonest collection first; the others: newest first), `GET /v1/orders/:orderId`.
- Kitchen: `GET /v1/locations/:locationId/kitchen-board` (no personal data);
  `POST /v1/orders/:orderId/accept`, `.../prep` with `{ lineIds, to: "preparing" | "ready" }`,
  `.../send-out` (deliveries only, before `complete`), `.../complete`. They answer 200 with the order, also when the step was already done; a step that
  isn't allowed yet is a 409 `conflict`.
- A customer's order has `steps` (`{ status, at }`, without undone ones) and `expected` (`{ from, until, late }`, or null when there is nothing
  to wait for) ([ADR 0034](../decisions/0034-order-step-times.md)).
- The kitchen writes to the customer of an online order ([ADR 0033](../decisions/0033-kitchen-order-menu.md)):
  `POST /v1/orders/:orderId/kitchen-messages` with `{ text, key }`, admins and that kitchen's staff → the order with its `messages`. The
  customer's order has them as `kitchenMessages` until it is finished.
- Accepting automatically ([ADR 0032](../decisions/0032-accepting-automatically.md)): `PUT /v1/locations/:locationId/auto-accept` with
  `{ on }`, for admins and that kitchen's staff. The kitchen board and the location say `autoAccept`.
- Online orders off ([ADR 0035](../decisions/0035-switching-online-orders-off.md)): `GET` and `PUT /v1/locations/:locationId/online-orders`
  with `{ on: true }` or `{ on: false, minutes }` (5 to 1440, or null = until switched on), for admins and that kitchen's staff →
  `{ ordersOff: { until } | null }`. The kitchen board, the shop's locations and the collection slots (then without days) say `ordersOff` too.
- Unanswered orders ([ADR 0037](../decisions/0037-unanswered-orders.md)): each order on the kitchen board has `answerBy`, when somebody must
  have accepted it; null once accepted.
- Times when busy ([ADR 0036](../decisions/0036-times-when-busy.md)), both for admins and that kitchen's staff:
  `PUT /v1/locations/:locationId/extra-time` with `{ minutes }` (0 to 60) makes new orders take longer for an hour → `{ wait }`, which the
  kitchen board says too. `PUT /v1/orders/:orderId/delay` with `{ minutes }` (0 to 240) after the first promise, 0 = back to it → the order.
  The collection settings have the rule as `busy: { orders, minutes } | null`; the collection slots say `busyMinutes` only while it is longer
  than usual; the customer's order has the first promise as `expected.was`.
- Customers cancel ([ADR 0041](../decisions/0041-customers-cancel.md)): `POST /v1/storefront/:tenant/orders/:orderId/cancel` until the kitchen
  accepts (then 409 `already_accepted`), after that `…/cancel-request` with `{ reason }`. Only with the checkout's key in `X-Order-Key`, or the
  account's token: otherwise 403 `not_your_order`. `GET …/orders/:orderId` then also has `yours`. Staff say no with
  `POST /v1/orders/:orderId/cancel-request/decline`, and yes by cancelling.
- Cancel ([ADR 0017](../decisions/0017-cancelling-orders.md)): `POST /v1/orders/:orderId/cancel` with `{ reason }` (`sold_out`,
  `too_busy`, `kitchen_closed`, `customer_asked`, `other`) → the order, with `cancellation: { reason, refunded }`. `refunded: false` =
  the refund failed; sending it again retries only that. Already handed over or not paid yet → 409.
- Undo: `POST /v1/orders/:orderId/undo` with `{ step: "accept" }`, `{ step: "send_out" }`, `{ step: "complete" }` or
  `{ step: "prep", from: "preparing" | "ready", lines: [{ id, to: "waiting" | "preparing" }] }`. Already
  undone → 200; the order has moved on → 409. In an order's `history`, `undone: true` marks a step back.

## Delivery areas ([ADR 0018](../decisions/0018-delivery-areas.md))
- `GET /v1/locations/:locationId/delivery` → `{ paused, areas }`. Admin only, each answering the same: `PUT` it with
  `{ paused }`, `POST /v1/locations/:locationId/delivery-areas`, `PUT` and `DELETE /v1/delivery-areas/:areaId`. An area is
  `{ name, postcodes: ["WA14", "WA14 9"], feePence, minOrderPence, minMinutes, maxMinutes }`.
- Public: `POST /v1/storefront/:tenantSlug/locations/:locationSlug/delivery-check` with `{ postcode }` → `delivers: true` with the
  terms, or `delivers: false` with a `reason` (`outside`, `paused`, `no_delivery`).
- Ordering ([ADR 0019](../decisions/0019-delivery-at-checkout.md)): the basket takes `delivery: { postcode }`, the checkout
  `delivery: { line1, line2, city, postcode }`; left out = collected. A priced basket answers with `delivery: { postcode, feePence,
  travelMinutes, windowMinutes, problem }`, and its total includes the fee. `collectionAt` is when the kitchen must have it ready.
  Orders have `delivery: { from, until, … }` or null. `GET /v1/orders/:orderId` has the address.
- Notes and allergies ([ADR 0021](../decisions/0021-customer-notes-and-allergies.md)): checkout lines take `note`, a delivery takes
  `driverNote`, the order takes `allergies` (left out = none; empty is a 400). `POST /v1/orders/:orderId/accept` needs
  `{ allergiesRead: true }` when there are any. None of them are in the customer's own order.
- Till ([ADR 0022](../decisions/0022-till.md)), admins and that kitchen's staff: `GET /v1/locations/:locationId/till/menu` → `{ location, menus }`;
  `POST /v1/locations/:locationId/till/orders` with `kind` (`eat_in` + `table`, `takeaway`, `phone` + `name` and `phone`), `payment`
  (`cash`, `card`, or `later` for a phone order), `lines`, `expectedTotalPence` and `idempotencyKey` → `{ id, reference, totalPence }`.
  `POST /v1/orders/:orderId/payment` `{ method }` takes the money later. Cancelling takes `moneyReturned: true` once staff gave cash or
  card money back. Orders have `channel`, `tableLabel` and `unpaid`; `customerName` and `customerPhone` can be null.
- Tables ([ADR 0028](../decisions/0028-tables-and-bills.md)), under `/v1/locations/:locationId/tables`: admins `POST` `{ label, seats }` and
  `PATCH /:tableId`; admins and that kitchen's staff `GET` (every table and its open bill), `GET /:tableId` (the bill with its rounds),
  `POST /:tableId/orders` (like the till, with `billId`: the bill the waiter saw, or `null`) and `POST /:tableId/bills/:billId/payment`
  `{ method, expectedTotalPence }` (`method: null` when everything was cancelled). An order's `openTable` says it is on an unpaid bill.
- Drivers ([ADR 0020](../decisions/0020-drivers.md)), role `driver` only: `GET /v1/driver/orders` → `{ now, mine, waiting, cancelled }`
  (customer details in `mine` only); `POST /v1/driver/orders/:orderId/take`, `.../delivered`, `.../return` with `{ reason }`
  (`nobody_home`, `wrong_address`, `refused`, `other`, `mistake`). Each answers with the new list; a repeated step is a 200, someone
  else's order a 409. The kitchen screen and order page get `driverName` and `deliveryProblem`.
- Messages ([ADR 0025](../decisions/0025-driver-messages.md)), `{ text, key }`, the same key again adds nothing: the driver with
  `POST /v1/driver/orders/:orderId/messages` (answers with the board, `messages` per order in `mine`), the customer with the public
  `POST /v1/storefront/:tenantSlug/orders/:orderId/messages`. The customer's order has `driverMessages`, `null` unless a driver has it;
  writing then is a 409. Admins read all of them with `GET /v1/orders/:orderId/messages`.

## Writes
- `POST` creates (201), `PATCH` updates only the fields sent (200; an empty body or an unknown
  field is a 400), `PUT` replaces a set (200), `DELETE` removes (204). Records with history are
  deactivated (`isActive: false`) rather than deleted.
- Every write records an entry in `audit_events` (who, what, which record, the new values) in the
  same transaction. Admins read them with `GET /v1/audit-events?area=&actorId=&cursor=`
  ([ADR 0014](../decisions/0014-activity-log.md)). A new action also needs words in `apps/web/src/lib/activity.ts`.
- Checkout requires an `idempotencyKey` (UUID) in the body; a retry returns the original order.
