# 0027: Drawn pictures instead of photos

Date: 24 Dec 2026. Status: accepted for the demo.

## Context
The menu pages were only text. Photos need somewhere to store them (a paid service), and real photos of real dishes, which we don't have.
The approved designs ([19 to 23](../design/stitch/screen-prompts.md)) use drawings, like the sign-in pages.

## Decision
- **A fixed set of 20 drawings**, one per kind of food, as small SVG files in `apps/web/public/pictures/food`. All burgers share the burger.
- **A dish and a brand each have `picture`**: one of the 20, or none. It is an enum in the database, so a page can never be told to load another file.
- **None is fine.** The card then has no drawing. The app never guesses one from the name.
- **An admin chooses it** on the dish and brand pages. The change is in the activity log like any other.
- **Drawings are decoration**: they have no alternative text, because the name beside them says what the dish is.

## Known limits
- A drawing shows the kind of food, not the dish itself, and says nothing about allergens.
- A new drawing needs a migration, a file and a name in `apps/web/src/lib/pictures.ts`.
- When photos come, they need storage (manager approval), sizes, alternative text and a check that they are ours to use.
