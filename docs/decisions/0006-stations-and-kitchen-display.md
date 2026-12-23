# 0006: Kitchen stations, order steps and a display that keeps asking for updates

Date: 15 Dec 2026 (Day 9). Status: accepted for Phase 1. The example stations and the order steps
are still to be confirmed by the manager.

## Context
FOS-020 and FOS-032/033 ask for an order list with history and a kitchen display where each dish
goes to the right station (AC-02) and shows within two seconds (AC-06).

## Decision
- **Stations are data**: each location has its own, edited by admins. The seed creates four examples
  (Grill, Fryer, Rice, Cold).
- **Routing is by menu category** per location ("BUNMOB: Burgers → Grill"), so a new dish is routed
  without extra work. Each order line stores its station when the order is placed; later routing
  changes affect new orders only.
- **No dish is ever hidden.** A dish without a station, or whose station is switched off, shows under
  "No station", and every station's screen points to it.
- **Steps**: `placed → accepted → preparing → ready → completed`. A person accepts the whole order and
  hands it over. In between, stations move their own dishes (`waiting → preparing → ready`) and the
  order follows: preparing at the first dish started, ready at the last dish ready.
- **Safe to repeat**: each step locks the order row, and a step already done answers 200 without
  changing anything. Double taps, two screens and two stations finishing together are all safe.
- **A wrong tap can be undone** (added 16 Dec 2026). The display offers Undo for the last tap made on
  that screen. The request names the tap and what each dish was before it, not "the last step", so
  pressing it twice takes back one step only, and one station can't undo another's work. If the order
  has moved on, it is refused (409). "Collected" can be undone for 15 minutes. The history keeps both
  the step and the undo.
- **Any signed-in role may move orders along.** This is the exception to "writes are admin only":
  it is the kitchen's job. Each change records who did it, in the order's history and the audit log.
- **Asking, not pushing**: the display asks for the whole board one second after the last answer, so
  a new order shows after at most that second plus one request. (A two-second pause was measured first
  and was too slow: 3.6 seconds. With one second, eight orders took 0.2 to 1.1 seconds.) It is simple,
  recovers by itself, and is enough for a few screens. If the connection drops, the last orders stay on
  screen with a warning.
- **A chime for new orders** (added 16 Dec 2026), off until someone turns it on. Each station's screen
  rings only for its own dishes. The browser makes the sound itself, so there is no sound file. Browsers
  block sound until someone taps the page, so after a reload the display says the sound is paused.
- **Privacy**: the board has no customer name or phone, because it hangs on a wall. (Notes and allergies are on it since [ADR 0021](0021-customer-notes-and-allergies.md).) Staff see both on
  the order's own page.

## Known limits
- Cancelling an order came later: [ADR 0017](0017-cancelling-orders.md).
- Staff aren't tied to a location: any member of staff can open any kitchen of their business.
- Only the last tap on a screen can be undone, and reloading the screen forgets it. The customer may
  already have seen "Ready to collect"; their page corrects itself.
- The chime plays once per order. It doesn't repeat until someone accepts.
- With many screens, or a need for faster updates, the board should be pushed (server-sent events).
