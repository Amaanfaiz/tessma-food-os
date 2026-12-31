# Design system

Live gallery: `http://localhost:3000/design`. Storefront design: `http://localhost:3000/design/storefront`.
Blueprint reference: §42 (UI/UX), §41 (WCAG 2.2 AA).

## Principles

1. **Customer screens sell; staff screens are fast.** Storefronts are brand-coloured and
   photo-friendly; kitchen and admin screens use the neutral platform look, large targets and
   few taps (§42).
2. **One platform, many brands.** Layout, spacing and components are shared; each brand only
   supplies its accent colour (from the database). No brand is hard-coded.
3. **Accessible by default.** Every colour pair is tested; every control is at least 44 px
   (one exception, for a mouse only: see Staff pages);
   focus is always visible; motion respects "reduce motion".

## Tokens (`apps/web/src/app/globals.css`)

| Group | Tokens | Use |
|---|---|---|
| Platform | `primary-50/100/600/700`, `on-primary` | Admin, kitchen, links, brands without a colour |
| Brand | `accent`, `on-accent` | Set per brand with `<BrandTheme color>`; text colour computed |
| Neutrals | `surface`, `canvas`, `border`, `border-strong`, `ink`, `ink-muted` | Backgrounds, dividers, text |
| Tessma | `gold`, `highlight`, `on-highlight`, `panel`, `panel-raised`, `on-panel` | The name and small marks; the chosen section and the basket bar; dark panels |
| Focus | `focus` | The 3 px outline on every focused control |
| Status | `danger-*`, `success-*`, `warning-*`, `info-*` | Alerts, badges, order states |
| Shape | `radius-sm/md/lg`, `radius-control`, `shadow-card`, `shadow-raised` | Cards, dialogs; `control` is for buttons |
| Type | `font-sans`, `font-heading` | Text; `h1` to `h3` use `font-heading` automatically |

Type: Geist. Page title 30 px bold, section 20 px bold, card title 18 px semibold, body 16 px
(never smaller for reading), secondary 14 px muted. Spacing: Tailwind's 4 px scale.

### Two looks

| | Plain look (default) | Customer look (`<CustomerTheme>`) |
|---|---|---|
| Where | Staff, kitchen and platform pages | `/order` and the storefront design |
| Background | Light grey | Cream, or near black when the phone is set to dark |
| Buttons and links | Teal | Orange-red, with gold for the name and small marks |
| Headings | Geist | Fraunces (serif) |
| Text | Geist | Plus Jakarta Sans |
| Button shape | 10 px corners | Fully round |

The customer look started as "Look A" ([designs](stitch/export/)) and became black and gold with photos after the demo
([ADR 0030](../decisions/0030-photos-and-dark.md)). It is the
`.customer` block in `globals.css`: the same token names with different values, so components work in
both without changes. A second `.customer` block gives the dark values. For text on a status colour use `text-surface`,
never `text-white`: in dark those colours are light.

### Accessibility checks (automated)
`src/lib/color.test.ts` reads `globals.css` and checks, for the plain look and the customer look in light and dark, that every text pair reaches
**4.5:1** and every control outline reaches **3:1**. It also checks text on **any** brand colour: the app picks
white or black, whichever is stronger (always at least 4.58:1). Our dark ink was not enough for
some mid-tone colours (4.48:1 on `#777777`), which the test caught; black is used on brand colours.

## Components (`apps/web/src/components/ui`)

| Component | Notes |
|---|---|
| `Button` | Variants: primary, accent (brand), secondary, ghost, danger. 44/48 px. `loading` blocks repeat presses (checkout). `buttonClass()` gives links the same look |
| `ChoiceRow` | A radio button or checkbox whose whole row can be pressed. Teal when chosen, for every brand |
| `SplitPage` | For getting in: a dark or teal panel with a drawing from `public/pictures`, and one card with the form. A strip on top on phones |
| `FoodPicture`, `PictureTile`, `PictureSpot` | A drawing of a kind of food: alone, on a soft tint of the brand's colour, or on a pale circle. Nothing if there is none |
| `DishImage`, `BrandImage` | The photo; without one, the drawing. Always decorative |
| `Logo` | Tessma's mark, a draft |
| `PasswordField` | A password with a Show button. Hidden again after a failed try |
| `Icon` | Small line icons drawn in code; always decorative |
| `Badge` | Tones: neutral, success, warning, danger, info, accent |
| `Card` | Surface with border and soft shadow |
| `Tabs` | Links that switch between lists on one page, such as open and finished orders |
| `DataTable`, `DataRow`, `Cell` | A list as a table. Each row starts with a link; number columns are right-aligned; scrolls sideways inside itself on a phone |
| `Stat` | One number with its name above it, optionally a link to the page behind it |
| `Price` | Integer pence → `£8.95`; reduced price announced as "Was …, now …" |
| `AllergenList` | The 14 UK allergens by their legal names; says "No allergens declared." rather than nothing |
| `QuantityStepper` | Labelled −/+ buttons, limits, count announced to screen readers |
| `DishSearch`, `DishFilterDialog` (storefront) | Search and filters above a menu; the results take the place of the page (ADR 0042) |
| `DietLine` | "Vegan · Halal": only what an admin has confirmed |
| `RemoveDialog` (storefront) | Asks before the last one of a dish leaves the basket from the menu, or which one when they were chosen differently |
| `useModal` | For every native modal: opens it, and closes it when its page is left, because Next.js keeps that page hidden |
| `OrderMenu`, `KitchenDialog` (kitchen) | The three dots on an order: undo, message, details, cancel. Only the next step is a big button (ADR 0033) |
| `LoadingState`, `EmptyState`, `ErrorState` | The shared looks for every screen's non-success states |
| `BrandTheme` | Wraps an area in a brand's accent colour |
| `CustomerTheme` | Wraps an area in the customer look, and loads its fonts |

## Staff pages

- **Menu.** Admins have fourteen pages, so they are grouped: every day, menus and kitchens, customers
  and offers, business. From 1280 px the groups stand down the side; below that they are behind a
  **Menu** button. Managers get the same with the pages of their own kitchen. Kitchen staff and drivers have few links and get one row. All links are in
  `src/lib/staff-nav.ts`; put a new page in a group there.
- **Page.** `PageHeader` (title, way back, one main action), then `Tabs`, then the list, then `MoreLink`.
- **Lists.** `DataTable` when people compare columns; cards when each item is a few lines of text.
- **Row height.** With a mouse, the links down the side are 32 px high so all of them fit on a laptop.
  Touch screens keep 44 px.

## Storefront design (Days 6–7 preview)

This is the first design, kept at `/design/storefront`. The real pages at `/order` now follow Look A.

Mobile-first; two columns from 1024 px (menu + sticky basket).

1. **Header**: location, fulfilment and timing, basket with item count.
2. **Brand switcher**: all brands at the location, each in its own colour (pressed state shown).
3. **Brand banner** in the brand's accent, then **categories** with product cards: name,
   description, allergens, price, Add. Unavailable products show **Sold out** and can't be added.
4. **Options dialog** (native modal: focus trapped, Escape closes): required choices
   pre-selected, optional extras with limits, live price, quantity. A choice shows the allergens it adds.
   The kitchen reads answers without the questions, so write "Large biryani", not "Large" ([0031](../decisions/0031-choices-and-cutlery.md)).
   **Goes well with**: up to four cheaper dishes from the brand's other sections, never ticked beforehand,
   added as their own basket lines (`lib/suggestions.ts`).
5. **One basket across brands**, grouped by brand with its colour, quantities editable,
   subtotal, checkout (Day 8).

### Where the app differs from the Stitch designs

- The site header and the demo notice stay on every page.
- The collection code uses the plain font, because it is read out loud.
- Photos from a fixed set ([ADR 0030](../decisions/0030-photos-and-dark.md)), and drawings where there is none
  ([ADR 0027](../decisions/0027-drawn-pictures.md)). On a brand's colour they stand on a pale circle, so they are clear on any colour.
- Allergens keep their full legal names, and hints sit above their fields.

The preview uses a **synthetic sample menu** (`src/design/sample-menu.ts`), not real dishes or prices.

## For Figma

The trainee's Figma file should mirror these token names and components one-to-one, so design
and code stay in step. Real brand logos, photos and menus need the manager's approval.

## Google Stitch

The redesign starts from [the Stitch brief](stitch/screen-prompts.md): the rules Stitch must follow
([DESIGN.md](stitch/DESIGN.md)) and one prompt per screen. Customer screens 1 to 7, the
sign-in screens 16 to 18 and the menu pages 19 to 23 are approved and built; the other loyalty and staff screens are not designed yet. This page stays the source of truth for the code.
