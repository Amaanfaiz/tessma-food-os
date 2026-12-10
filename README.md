# Tessma Food OS

A multi-brand food ordering and kitchen platform. Customers order from several brands in one
basket; the order flows to central order management and the kitchen display.

**Status: Phase 1 prototype, Day 1 of 10.** See [the plan](docs/plan.md) and
[the Phase 1 requirements](docs/requirements/phase-1.md).

> Built by a trainee in the FITSOL Engineering Academy. All data is synthetic. Brand names are
> placeholders for the first multi-brand kitchen; nothing here is a live service.

## Structure

| Path | What it is |
|---|---|
| `apps/web` | Customer and staff website: Next.js 16, React 19, Tailwind CSS 4 |
| `apps/api` | Backend API: NestJS 12 (modular monolith), Vitest |
| `docs/` | Requirements, plan, architecture decisions |

## Run it locally

Needs Node 24.

```bash
npm install
npm run dev:api   # http://localhost:4000/health
npm run dev:web   # http://localhost:3000 (in a second terminal)
```

The home page shows whether the API is reachable.

## Checks

```bash
npm run check   # lint, typecheck, unit + e2e tests, build (same as CI)
```
