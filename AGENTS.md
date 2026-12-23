# Tessma Food OS: agent instructions

Shared by Claude Code (via CLAUDE.md) and Codex. Change rules here only. App-specific notes:
`apps/web/AGENTS.md` (Next.js) and `apps/api/AGENTS.md` (NestJS).

## Scope
Phase 1 prototype of Tessma Food OS (multi-brand food ordering → kitchen acceptance), built by a
FITSOL Engineering Academy trainee. Requirements: `docs/requirements/phase-1.md`. Plan:
`docs/plan.md`. Decisions: `docs/decisions/`.

## Layout
- `apps/web`: Next.js 16 (App Router, `src/`), React 19, Tailwind 4. Talks to the API over HTTP only.
- `apps/api`: NestJS 12 modular monolith (ESM: relative imports end in `.js`), Prisma 7 + PostgreSQL 18, Zod, Vitest.
  Conventions: `docs/architecture/api-conventions.md`. Data model: `docs/architecture/data-model.md`.
- Never edit an applied migration; add a new one. E2E tests use only the `_test` database.

## Commands (from the repo root)
- `npm run db:up` / `db:down`: local Postgres (Docker, port 5433; reads `.env`)
- `npm run db:migrate` (`prisma migrate dev`), `npm run db:seed`: schema changes and synthetic data
- `npm run dev:api` (http://localhost:4000, docs at /docs) and `npm run dev:web` (http://localhost:3000)
- `npm run lint` / `npm run typecheck` / `npm test` / `npm run build`
- `npm run test:browser`: the demo in real Chrome, on the built apps and the test database (`apps/web/e2e`)
- `npm run check`: all of the above. Run it before saying a change is done and report the real output.

## Rules
- **Public repository**: synthetic data only. No real customers, menus, prices, credentials,
  card numbers or internal documents (the blueprint PDF stays out of git).
- Secrets only in `.env` / `.env.local` (git-ignored); document names in `.env.example`.
- Every query is tenant-scoped (`@TenantId()` + `where: { tenantId }`); new tables get `tenant_id`
  and `(tenant_id, id)` foreign keys. Every new endpoint gets a cross-tenant e2e test.
- Every route requires sign-in unless marked `@Public()`; writes are `@Roles('admin')` unless a
  decision says otherwise, with a 403 test for the other roles. Writes record an audit event.
- Routes of a signed-in customer are `@Public()` (that is the staff guard) plus `@UseGuards(CustomerGuard)`;
  tenant and customer come only from `@CurrentCustomer()` (ADR 0015).
- The tenant only ever comes from the session (`@TenantId()`), never from a header, body or query.
- Never hard-code prices, tax rates, brand identities or location rules: they are data.
- Money is integer pence. Orders store the price and product details at purchase time.
- Validate on the server. Checkout must be idempotent (no duplicate orders or charges).
- Every screen handles loading, empty, error and success states. Target WCAG 2.2 AA.
- UI uses the tokens in `apps/web/src/app/globals.css` and components in `src/components/ui`
  (`docs/design/design-system.md`). No raw hex colours in components; brand colours via `BrandTheme`.
- Never disable safeguards, bypass permissions or run destructive commands to fix a dev problem.

## Workflow and approvals
- One issue per feature branch, small commits, PR with CI green; the other agent reviews read-only.
- Manager approval needed for: paid services or accounts (payments, hosting, telemetry such as
  NestJS Observe, Expo/EAS), dependencies with licences or costs, any real data.
