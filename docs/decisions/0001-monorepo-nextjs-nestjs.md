# 0001: One repository, Next.js web app and NestJS API

Date: 10 Dec 2026. Status: accepted (stack and public repo confirmed by the manager).

## Decision

- One npm-workspaces repository: `apps/web` (Next.js 16, React 19, Tailwind 4) and
  `apps/api` (NestJS 12, ESM, Vitest), following the blueprint's §37.1 stack.
- A **modular monolith** API (§37.2): one NestJS app, one module per business area, split
  later only if load requires it.
- PostgreSQL arrives on Day 2 with the data model.
- The repository is **public**: only synthetic data, no secrets, no internal documents.

## Removed from the generated scaffolds

- **NestJS Observe** (`@nestjs/observe`) and **NestJS Mau** (`@nestjs/mau`, `nest deploy`):
  hosted third-party services that need an account. Not added without manager approval.

## Consequences

- The web app talks to the API over HTTP (`API_URL`), never to the database directly.
- Shared types between web and API come later as a `packages/` workspace if needed.
