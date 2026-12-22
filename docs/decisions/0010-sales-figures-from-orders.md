# 0010: Sales figures come straight from the orders

Date: 22 Dec 2026. Status: accepted.

## Context
The owner needs to see how the business is doing: sales by day, brand, kitchen and dish. The blueprint asks
for financial reports and an executive dashboard. This is the first version of both.

## Decision
- **Worked out from the orders on every request**, not kept in a separate table of totals. The figures can't
  drift from the orders, and an index on the time an order was placed keeps it fast enough for now.
- **A sale is a paid order that wasn't cancelled**, VAT included, on the day it was **placed** by its own
  kitchen's clock. So a day's figure is the money that came in that day, also for orders collected later.
- **Compared with the same weekdays, up to the same time of day**: today with the same day last week, and
  7, 28 or 91 days with as many days before them. A quiet morning isn't compared with a whole Saturday.
- **All parts come from one snapshot** of the database, so the splits always add up to the total.
- **Admins only**, reading too. No customer names or phone numbers are in it.

## Known limits
- Sales, not profit: costs, fees and refunds aren't stored yet. Cancelling an order lowers the figure of the
  day it was placed.
- An order from two brands counts as one order for each, so the brands' orders can add up to more than the total.
- With kitchens in several time zones, "today" is the date at the oldest kitchen.
- With very many orders this needs totals stored per day.
- It isn't an accounting record: VAT returns must not be based on it.
