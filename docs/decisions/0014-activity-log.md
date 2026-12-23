# 0014: Activity log

Date: 22 Dec 2026. Status: accepted.

## Context
Every change by staff has been written to `audit_events` since the start, but nobody could see it.

## Decision
- **Admins only, and reading only.** The API has no way to change or remove an entry.
- **It starts with changes** to the menu, locations, team, discounts and so on. The kitchen's taps and sign-ins
  are there too, behind a filter, because they would bury the rest.
- **It shows the values that were saved, not the ones before**, because that is what the log holds.
- **Records have the name they have today**, looked up when the page is opened. Only ids are stored.
- An action without words of its own yet is shown under its technical name, never hidden.

## Known limits
- No old values, so it can't answer "what was the price before?" in one entry: look at the entry before it.
- Failed sign-ins and customers' orders aren't in it. Orders have their own history.
- Someone with direct access to the database could still change it.
- How long to keep it isn't decided (backlog 7). No filter by date and no download.
