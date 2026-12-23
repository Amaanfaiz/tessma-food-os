# Tessma Food OS

A multi-brand food ordering and kitchen platform. Customers order from several brands in one
basket; the order flows to central order management and the kitchen display.

**Status: Phase 1 prototype, Day 10 of 10.** See [the demo script](docs/demo.md),
[the acceptance report](docs/requirements/phase-1-acceptance.md), [the backlog](docs/backlog.md),
[the plan](docs/plan.md) and [the Phase 1 requirements](docs/requirements/phase-1.md).

> Built by a trainee in the FITSOL Engineering Academy. All data is synthetic. Brand names are
> placeholders for the first multi-brand kitchen; nothing here is a live service.

## Structure

| Path | What it is |
|---|---|
| `apps/web` | Customer and staff website: Next.js 16, React 19, Tailwind CSS 4 |
| `apps/api` | Backend API: NestJS 12 (modular monolith), Vitest |
| `docs/` | Requirements, plan, [architecture](docs/architecture/overview.md), [data model](docs/architecture/data-model.md), [API conventions](docs/architecture/api-conventions.md), [design system](docs/design/design-system.md), decisions |

## Run it locally

Needs Node 24 and Docker Desktop.

```bash
cp .env.example .env   # replace both "change-me" values with one long random password,
                       # and set SEED_ADMIN_PASSWORD / SEED_KITCHEN_PASSWORD / SEED_DRIVER_PASSWORD (12+ characters)
npm install
npm run db:up          # Postgres on 127.0.0.1:5433 (dev + test databases)
npm run db:migrate     # create the tables
npm run db:seed        # synthetic tenant, kitchen, 4 brands with demo menus, tax rates, staff accounts
npm run dev:api        # http://localhost:4000/health  ·  API docs: http://localhost:4000/docs
npm run dev:web        # http://localhost:3000 (in a second terminal)
```

Staff area: http://localhost:3000/staff. Sign in as `admin@tessma.example.test` (manages brands,
locations and the team) or `kitchen@tessma.example.test` (moves orders along, reads the rest), with the passwords you put in `.env`.
Each brand's menu (products, prices, VAT, allergens, sold out, option groups): Brands → a brand → Menu.

Customer site (no sign-in): http://localhost:3000/order → a kitchen → a brand's menu. Which business
it shows is `STOREFRONT_TENANT_SLUG` (default `tessma-demo`). Menus are cached and refreshed as soon
as staff save a change. Add dishes from several brands (with options) to one basket per
kitchen; the basket page shows the server's prices and VAT (ADR 0004).
Checkout asks for a name, a phone number and a collection time, then runs a **simulated payment**
you can approve or decline: no card, no money (ADR 0005). Opening hours: Staff → Locations → a kitchen.

Kitchen display: Staff → Kitchen. New orders appear within about two seconds. Choose a station to see only its
dishes; the address can be bookmarked on that station's screen. All orders with their history: Staff →
Orders. Stations and who cooks what: Staff → Locations → a kitchen (ADR 0006).
Design system: http://localhost:3000/design · storefront design: http://localhost:3000/design/storefront

## Checks

```bash
npm run check   # lint, typecheck, unit + e2e tests (needs db:up), build, browser test (same as CI)
```

The browser test (`npm run test:browser`, after `npm run build`) clicks through [the demo](docs/demo.md) in
the Google Chrome installed on your computer. It starts its own servers on ports 3100 and 4100 with the test
database, so your development data isn't touched. If it fails, `npx playwright show-trace <trace.zip>`
replays it step by step (the output names the file). Stop `npm run dev:web` before a build.

To show the app on a temporary public link, protected by `PREVIEW_PASSWORD`, see "Sharing a temporary
link" in [the demo script](docs/demo.md).
