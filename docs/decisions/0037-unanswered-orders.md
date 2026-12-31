# 0037: A warning for orders nobody accepts

Date: 30 Dec 2026. Status: accepted for the demo.

## Context
A new order rang once ([ADR 0032](0032-accepting-automatically.md)). If nobody heard it, only the staff front page said so
([ADR 0026](0026-needs-attention.md)), which nobody in a kitchen looks at.

## Decision
Amaan's choices, 30 Dec: three louder sounds, no warning for later orders before their time, and a person always decides.

- **After 5 minutes without an answer**, or when cooking has to start if that is later. The front page uses the same moment. An order
  with an allergy waits for a person too, so it warns also when accepting is automatic.
- **An alarm that sounds different from the new-order chime and louder**, three times, a minute apart. Then only the red warning stays,
  until someone accepts or cancels the order.
- **On every station's screen**, unlike the chime: the station it belongs to may be the empty one. Several orders at once make one sound.
- **The warning is in words**, at the top of the screen and on the order, never only a colour or a sound.
- **Nothing happens by itself.** The order isn't cancelled, and the customer isn't told.

## Known limits
- The sound must be switched on, on each device. A screen without sound only shows the red warning.
- How loud it is depends on the volume of the tablet.
- If no kitchen screen is open, nobody hears it. A phone notification needs approval.
- A customer can wait long if nobody ever answers.
