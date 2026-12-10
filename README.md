# Tessma Food OS

A multi-brand food ordering and kitchen platform. Customers order from several brands in one
basket; the order flows to central order management and the kitchen display.

**Status: Phase 1 prototype, Day 3 of 10.** See [the plan](docs/plan.md) and
[the Phase 1 requirements](docs/requirements/phase-1.md).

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
cp .env.example .env   # then replace both "change-me" values with one long random password
npm install
npm run db:up          # Postgres on 127.0.0.1:5433 (dev + test databases)
npm run db:migrate     # create the tables
npm run db:seed        # synthetic tenant, Altrincham kitchen, 4 brands
npm run dev:api        # http://localhost:4000/health  ·  API docs: http://localhost:4000/docs
npm run dev:web        # http://localhost:3000 (in a second terminal)
```

The home page lists the brands from the API and shows whether the API is reachable.
Design system: http://localhost:3000/design · storefront design: http://localhost:3000/design/storefront

## Checks

```bash
npm run check   # lint, typecheck, unit + e2e tests (needs db:up), build (same as CI)
```
