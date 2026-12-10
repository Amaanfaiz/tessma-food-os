# Architecture overview (Phase 1)

```
 Browser ──HTTP──▶ apps/web (Next.js) ──HTTP /v1──▶ apps/api (NestJS) ──Prisma──▶ PostgreSQL
                    server components                modular monolith               (Docker locally)
```

- **apps/web** renders pages on the server and calls the API over HTTP. It never talks to the
  database, so the API is the single place where rules and tenant isolation are enforced.
- **apps/api** is one NestJS application split into **modules by business area** (§37.2:
  "modular monolith"). A module owns its controller (HTTP), service (rules + queries) and DTOs.
  Modules may call each other's services, never each other's tables directly.
- **PostgreSQL** holds all data. Schema changes are Prisma migrations in
  `apps/api/prisma/migrations`, committed and never edited after they are applied.

## Modules

| Module | Day | Owns |
|---|---|---|
| `health` | 1 | Liveness check (`GET /health`) |
| `prisma` | 2 | The shared database client |
| `tenancy` | 2 | Resolving the current tenant (`TenantGuard`, `@TenantId()`) |
| `organisation` | 2, 4 | Companies, brands, locations |
| `catalogue` | 5 | Categories, products, modifiers, allergens |
| `ordering` | 7–8 | Basket validation, checkout, idempotency, payments (test mode) |
| `kitchen` | 9 | Order queue, stations, status changes |
| `identity` | 4 | Staff sign-in and roles (replaces the tenant header) |

## Request lifecycle

1. **Guard**: `TenantGuard` reads the tenant and rejects the request if it is missing or unknown.
2. **Pipe**: Zod schemas declared on `@Param`/`@Query`/`@Body` validate input → 400 on failure.
3. **Controller**: translates HTTP to a service call and wraps the result in `{ data }`.
4. **Service**: applies business rules; every query includes `tenantId`.
5. **Error filter**: any error becomes `{ error: { code, message, details? } }`.

## Configuration

One `.env` at the repository root (template: `.env.example`) is read by Docker Compose, Prisma,
the API and the web app. Real environments set variables directly; `.env` is never committed.

See also: [data model](data-model.md), [API conventions](api-conventions.md),
[decision 0002](../decisions/0002-tenant-isolation.md).
