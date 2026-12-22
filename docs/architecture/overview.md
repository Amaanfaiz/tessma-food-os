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
| `auth` | 4 | Staff sign-in, sessions, roles, and the tenant of each request |
| `audit` | 4 | Who changed what |
| `staff` | later | Staff accounts, their role and their kitchens |
| `organisation` | 2, 4 | Companies, brands, locations |
| `menu` | 5 | Categories, products, option groups, allergens, tax rates |
| `storefront` | 6, 7 | Public menus and basket pricing |
| `collection` | 8 | Opening hours and collection slots |
| `checkout` | 8 | Placing and paying for an order, idempotency |
| `stations` | 9 | Kitchen stations and who cooks what |
| `orders` | 9 | Order list, kitchen board, order steps |

## Request lifecycle

1. **Guard**: `AuthGuard` checks the session token and the role (401, 403), and takes the tenant from the
   session. `@Public()` routes skip it; the storefront finds its tenant by the shop's address.
2. **Pipe**: Zod schemas declared on `@Param`/`@Query`/`@Body` validate input → 400 on failure.
3. **Controller**: translates HTTP to a service call and wraps the result in `{ data }`.
4. **Service**: applies business rules; every query includes `tenantId`.
5. **Error filter**: any error becomes `{ error: { code, message, details? } }`.

## Configuration

One `.env` at the repository root (template: `.env.example`) is read by Docker Compose, Prisma,
the API and the web app. Real environments set variables directly; `.env` is never committed.

See also: [data model](data-model.md), [API conventions](api-conventions.md),
[decision 0002](../decisions/0002-tenant-isolation.md).
