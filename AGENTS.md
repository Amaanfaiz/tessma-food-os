# Tessma Food OS: agent instructions

Shared by Claude Code (via CLAUDE.md) and Codex. Change rules here only. App-specific notes:
`apps/web/AGENTS.md` (Next.js) and `apps/api/AGENTS.md` (NestJS).

## Scope
Phase 1 prototype of Tessma Food OS (multi-brand food ordering → kitchen acceptance), built by a
FITSOL Engineering Academy trainee. Requirements: `docs/requirements/phase-1.md`. Plan:
`docs/plan.md`. Decisions: `docs/decisions/`.

## Layout
- `apps/web`: Next.js 16 (App Router, `src/`), React 19, Tailwind 4. Talks to the API over HTTP only.
- `apps/api`: NestJS 12 modular monolith (ESM: relative imports end in `.js`), Vitest.

## Commands (from the repo root)
- `npm run dev:api` (http://localhost:4000) and `npm run dev:web` (http://localhost:3000)
- `npm run lint` / `npm run typecheck` / `npm test` / `npm run build`
- `npm run check`: all of the above. Run it before saying a change is done and report the real output.

## Rules
- **Public repository**: synthetic data only. No real customers, menus, prices, credentials,
  card numbers or internal documents (the blueprint PDF stays out of git).
- Secrets only in `.env` / `.env.local` (git-ignored); document names in `.env.example`.
- Every query is tenant-scoped; never trust a tenant or brand id sent by the client alone.
- Never hard-code prices, tax rates, brand identities or location rules: they are data.
- Money is integer pence. Orders store the price and product details at purchase time.
- Validate on the server. Checkout must be idempotent (no duplicate orders or charges).
- Every screen handles loading, empty, error and success states. Target WCAG 2.2 AA.
- Never disable safeguards, bypass permissions or run destructive commands to fix a dev problem.

## Workflow and approvals
- One issue per feature branch, small commits, PR with CI green; the other agent reviews read-only.
- Manager approval needed for: paid services or accounts (payments, hosting, telemetry such as
  NestJS Observe, Expo/EAS), dependencies with licences or costs, any real data.
