# 0030: Photos, and a light and dark customer look

Date: 29 Dec 2026. Status: accepted for the demo.

## Context
In the demo the customer pages looked far below the big delivery apps. The trainee chose the new direction: black and
gold for Tessma, food photos first, and light or dark as the customer's phone is set.

## Decision
- **A fixed set of 195 photos** (11 at first, the others on 29 December) in `apps/web/public/photos`, with their sources and licence in
  [SOURCES.md](../../apps/web/public/photos/SOURCES.md). They are free stock photos, not our own dishes.
- **A dish and a brand each have `photo`**: one of the set, or none. An enum in the database, like the drawings
  ([0027](0027-drawn-pictures.md)), so a page can never be told to load another file. An admin chooses it.
- **Photo, then drawing, then nothing.** A dish only gets a photo that really looks like it.
- **Three ready-made sizes per photo**, not Next.js's image service. That service fetches the photo without the visitor's
  preview password, so photos were missing on a shared link. The other way, photos without a password, weakens the lock.
- **Light and dark are the same tokens with other values** (`.customer` in `globals.css`). The phone decides; there is no
  switch. Staff and kitchen screens stay light.
- **Tessma's colours replace teal on customer pages**: orange-red for buttons, gold for the name and small marks.
- **Only true things are shown.** The drafts had ratings, distances, minutes and deals. The app doesn't know those yet, so
  the pages don't show them.

## Known limits
- A new photo needs a migration, three files, a source and a name in `apps/web/src/lib/photos.ts`. Uploading needs storage
  (manager approval).
- Customers choose their kitchen themselves; finding the nearest one is not built.
- The logo is a draft.
