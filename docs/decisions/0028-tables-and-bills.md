# 0028: Tables, and a bill that is paid at the end

Date: 24 Dec 2026. Status: accepted for the demo; real tables, tips and VAT for eating in are for the manager.

## Context
The till (ADR 0022) takes the money before the food. Guests at a table order, get their food, order more and pay when they leave.

## Decision
- **Admins set up the tables** of each kitchen: a number or short name, and seats. A table is switched off, never deleted, because
  old bills point to it. It can't be switched off while guests are there.
- **Every round of dishes is an ordinary till order** (`counter`, with the table's name). The kitchen's screen, stations, notes and the
  allergy rule are the same code. Staff still can't set a price.
- **A bill (`table_bills`) holds the rounds together** from the first dish until the guests pay. Its total is added up from its
  orders, never stored, so a cancelled round takes its price with it.
- **A table is in use while it has an open bill.** The first round opens it. The database allows one open bill per table.
- **Food first, money last.** An order on a bill may be served before it is paid. It can't be paid on its own.
- **Paid once, in cash or by card**, recorded only. All its orders are then paid with that method, and count as sales on the day they
  were ordered. If everything was cancelled, the table is freed without paying.
- **Nobody can add to, or pay, the wrong guests' bill.** The screen sends the bill and the total the waiter saw. If a colleague was first,
  nothing happens (409 `table_changed`) and the screen shows the table as it is now. Every change locks the table's row first.
- **An allergy is asked once.** It is filled in again for the next round, and the kitchen confirms it each time.
- **Admins and the kitchen's own staff** use the screen, on a phone, tablet or computer. There is no separate waiter role yet.

## Known limits
- No split bills, tips, bookings, ordering by QR code, moving guests to another table, or printed receipts.
- One dish can't be taken off a round: cancel the round and send it again. A round that was served can't be cancelled.
- Paying is possible while a round isn't served yet; the screen says so.
- An "Eat in" order on the till is paid at once and doesn't mark a table as in use.
- The list refreshes every 30 seconds, not at once. The bill of guests who left without paying stays open.
- An order being typed in is lost when the page is left.
