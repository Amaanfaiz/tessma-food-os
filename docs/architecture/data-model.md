# Data model (Phase 1)

Source of truth: `apps/api/prisma/schema.prisma`. Blueprint reference: §5 (hierarchy), §39 (master data).

```
Tenant ─┬─ Company ─┬─ Brand ──┬─ Category ── Product ── ProductModifierGroup ── ModifierGroup ── Modifier
        │           │          │                └─ TaxRate (per tenant)
        │           │          └─ BrandLocation ─┐
        │           └─ Location ─┬───────────────┘
        │                        ├─ OpeningHours (per weekday)
        │                        ├─ SpecialDay (per date)
        │                        └─ Station ── CategoryStation ── Category (who cooks what)
        ├─ Order (at a Location) ─┬─ OrderLine (per Brand, Product and Station, prices copied)
        │                         ├─ OrderStatusEvent (audit trail)
        │                         └─ Payment (one per order)
        └─ StaffUser ─┬─ StaffSession
                      ├─ StaffLocation ── Location (everyone but admins)
                      └─ AuditEvent (actor)
```

| Table | What it is |
|---|---|
| `tenants` | A business using the platform. The isolation boundary. |
| `companies` | A legal entity of the tenant (tax and bank details later). |
| `brands` | A customer-facing food brand. Several can share one kitchen. |
| `locations` | A physical kitchen or restaurant, with its time zone and collection rules (preparation time, slot length, days ahead, and the most orders per collection time: null = no limit, [ADR 0007](../decisions/0007-orders-per-collection-time.md)). `auto_accept`: new orders are accepted without a tap ([ADR 0032](../decisions/0032-accepting-automatically.md)). `orders_off`: no new online orders, until `orders_off_until` or, if that is null, until switched on ([ADR 0035](../decisions/0035-switching-online-orders-off.md)). `busy_orders`, `busy_minutes`: so many open orders add so many minutes; `extra_minutes`, `extra_minutes_until`: added by staff for a while ([ADR 0036](../decisions/0036-times-when-busy.md)). |
| `delivery_areas`, `delivery_postcodes` | Where a kitchen delivers, for which fee, minimum and time. A postcode is in at most one area of a kitchen ([ADR 0018](../decisions/0018-delivery-areas.md)). |
| `opening_hours` | When a location takes orders: at most one period per weekday, in local minutes. |
| `special_days` | Different hours on one local date, instead of the weekday's; no hours = closed all day ([ADR 0008](../decisions/0008-special-days.md)). |
| `stations` | A work area in one kitchen with its own screen (e.g. Grill), on/off. |
| `category_stations` | Which station cooks a menu category at a location (at most one). |
| `brand_locations` | Which brands trade from which location. |
| `tax_rates` | The VAT rates the business uses ("Standard rate" 2000 = 20%). Products point at one. |
| `categories`, `products` | A brand's menu. Price in pence, a tax rate, confirmed allergens, confirmed diets and spice levels (empty = not confirmed, ADR 0042), available on/off, and optionally one of the 20 drawings (ADR 0027; brands too). |
| `modifier_groups`, `modifiers`, `product_modifier_groups` | Option groups such as size and extras, with min/max choices and extra cost in pence. |
| `orders` | One customer order at one location, with a name, phone, the time it must be ready, totals and an idempotency key. A delivery also has its address, arrival times and fee ([ADR 0019](../decisions/0019-delivery-at-checkout.md)), and its driver ([ADR 0020](../decisions/0020-drivers.md)). Notes and allergies: [ADR 0021](../decisions/0021-customer-notes-and-allergies.md). `channel` and `table_label` say where it was taken ([ADR 0022](../decisions/0022-till.md)), `table_bill_id` which guests pay for it at the end ([ADR 0028](../decisions/0028-tables-and-bills.md)). `promised_at`: what the customer was told first, once staff gave it another time ([ADR 0036](../decisions/0036-times-when-busy.md)). |
| `dining_tables` | A table at a location: a short name, seats, on or off. Never deleted ([ADR 0028](../decisions/0028-tables-and-bills.md)). |
| `table_bills` | What one group of guests orders at a table until they pay: opened, closed, by whom, cash or card. At most one open per table; the total is added up from its orders. |
| `order_lines` | One product in an order, tagged with its brand; prices and names copied at purchase. Has its station and how far it is (`prep_status`). |
| `order_status_events` | Every status change of an order and who made it (empty = checkout). |
| `payments` | The payment of an order: provider, its reference, amount, status (`authorized` = held on the card until the kitchen accepts, [ADR 0040](../decisions/0040-stripe-test-payments.md)), and the refund if the order was cancelled ([ADR 0017](../decisions/0017-cancelling-orders.md)). For the till the provider is `till_cash`, `till_card` or `till` (not paid yet). Never card details. |
| `cancel_requests` | A customer asks to cancel an accepted order: why, and who said no ([ADR 0041](../decisions/0041-customers-cancel.md)). One per order. |
| `order_messages` | Between a customer and the driver who has the order. Append-only; each belongs to one driver's trip ([ADR 0025](../decisions/0025-driver-messages.md)). |
| `kitchen_messages` | What the kitchen wrote to the customer of an online order, and who did ([ADR 0033](../decisions/0033-kitchen-order-menu.md)). |
| `order_feedback` | A customer's rating of a collected order, and who dealt with it. One per order ([ADR 0013](../decisions/0013-customer-feedback.md)). |
| `discounts` | A code customers type to pay less: percentage or amount, dates, minimum spend, number of uses. Optionally hours of the day, and kitchens in `discount_locations` (none = all). Orders and their lines keep a copy of what it took off ([ADR 0012](../decisions/0012-discount-codes.md)). |
| `catering_enquiries` | A customer asking for catering: the event, their contact details and a status. Not an order ([ADR 0011](../decisions/0011-catering-enquiries.md)). |
| `catering_enquiry_events` | What happened with an enquiry: status, note, who (null = the customer) and when. Append-only. |
| `catering_items`, `catering_settings` | Packages and extras a quote can be made of, and the deposit, days to answer and VAT rate ([ADR 0024](../decisions/0024-catering-quotes.md)). |
| `catering_quotes` | A price for an enquiry, with copies of its lines. New versions are added; only the answer is filled in later. |
| `customers` | A customer's account: email, scrypt password hash, name, optional phone and birthday (no year). Orders made while signed in point to it ([ADR 0015](../decisions/0015-customer-accounts.md)). |
| `loyalty_settings` | The loyalty rules of a tenant. Points aren't stored: they are added up from `orders` ([ADR 0016](../decisions/0016-loyalty.md)). |
| `offer_consents` | Every yes or no to offers by email or text: the exact words, when, where and by whom. Append-only, deleted with the account ([ADR 0023](../decisions/0023-customer-list-and-offers.md)). |
| `marketing_rules` | The three automatic messages of a tenant: on or off, when, the words, an optional discount code ([ADR 0029](../decisions/0029-automatic-messages.md)). No row = the suggestion, off. |
| `campaigns` | An offer to everyone who said yes: its words, an optional discount code, when it goes, and how many people got it ([ADR 0038](../decisions/0038-bulk-offers.md)). |
| `marketing_messages` | Messages prepared for customers, word for word, one per customer and occasion (for an offer: the campaign's id). **Never sent.** Deleted with the account. |
| `customer_sessions` | A signed-in customer: SHA-256 hash of the token, expiry. Separate from staff sessions. |
| `staff_users` | A member of staff: email, scrypt password hash, role (`admin`, `manager`, `brand_manager`, `kitchen` or `driver`), the brand of a `brand_manager` and of nobody else ([ADR 0045](../decisions/0045-brand-sub-managers.md)), active flag, and whether the password is still temporary. |
| `kitchen_sold_out` | A dish that is sold out at one kitchen; no row = on sale there ([ADR 0044](../decisions/0044-dishes-per-kitchen.md)). |
| `kitchen_prices` | Prices kitchens asked for: waiting, approved with a first day, declined or withdrawn. The newest approved one that has started counts, otherwise the product's own; null = back to that (ADR 0044). |
| `staff_locations` | The kitchens a manager runs, the one kitchen of a brand sub-manager, a member of the kitchen staff may open, or a driver delivers for. Admins have none: they see all ([ADR 0009](../decisions/0009-staff-accounts-and-kitchen-access.md)). |
| `staff_sessions` | A signed-in session: SHA-256 hash of the token (never the token), expiry. |
| `audit_events` | Who changed what and when: action, record, new values. Append-only. |

## Rules built into the schema

1. **Tenant isolation in the database.** Every business table has `tenant_id`, and child rows
   reference parents by `(tenant_id, id)`. Postgres therefore refuses, for example, a brand of
   tenant A that points at a company of tenant B (tested in `organisation.e2e-spec.ts`).
2. **Money is integer pence**; VAT is integer basis points (`2000` = 20%). No floats. Database
   CHECKs refuse negative prices and extra costs, and rates outside 0–100%.
3. **Nothing commercial is hard-coded**: prices, VAT rates (`tax_rates`), brand names and colours are rows.
   A product, its category and its option groups must belong to the **same brand** (checked by the API).
4. **Orders are history.** `order_lines` copy the product name, unit price, VAT rate and chosen
   modifiers, so later menu changes never alter a past order (acceptance test AC-08).
5. **No duplicate orders.** `orders` has a unique `(tenant_id, idempotency_key)`: a retried
   checkout finds the existing order instead of creating a second one (AC-04).
6. **Allergens** use the 14 allergens UK law requires to be declared (an enum, not free text).
   They are never defaulted: the API needs the full list and an explicit confirmation to create a
   product or change its allergens; an empty list means "none of the 14".
8. **Option groups**: `0 ≤ min_select ≤ max_select`, `max_select ≥ 1` (database CHECK).
7. **IDs are UUIDv7**: unique across tenants and roughly time-ordered.

## Not yet modelled

Refunds of part of the money, and payouts. They will be added as new migrations.
