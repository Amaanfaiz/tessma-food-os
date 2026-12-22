# 0008: Holidays and special opening hours

Date: 22 Dec 2026. Status: accepted.

## Context
Opening hours repeat every week. A kitchen couldn't close for Christmas Day, or open late on one date,
without changing the weekly hours and remembering to change them back.

## Decision
- **One row per kitchen and local date** in `special_days`. It replaces that weekday's hours for that date:
  either one period, or closed all day. It can also open a weekday that is normally closed.
- **The same rules apply everywhere**: the list of times and the check at checkout both use it, along with
  the preparation time, slot length and order limit.
- **Admins change it, any role can read it, and changes are audited.** Dates run from today, by the
  kitchen's own clock, to two years ahead, which catches a mistyped year.
- **Orders already taken are kept.** The staff screen says how many fall outside the new hours, so somebody
  can call those customers. Cancelling them needs refunds (backlog 3).
- **No built-in list of bank holidays.** Whether a kitchen opens on one is its own choice.

## Known limits
- One period per date, not past midnight, as for the weekly hours.
- Set per kitchen and per date: no repeating every year and no copying to other kitchens.
- Customers see that the date isn't offered, not why.
