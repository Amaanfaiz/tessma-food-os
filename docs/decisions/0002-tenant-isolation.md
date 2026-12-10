# 0002: Tenant isolation in the schema, the services and the API

Date: 10 Dec 2026. Status: accepted for Phase 1.

## Context
The blueprint makes multi-tenancy a day-one requirement (§37.2) and lists "user accesses another
tenant's records → access denied" as a go-live test (§48). Isolation that relies only on every
developer remembering a `where` clause fails silently.

## Decision
Three layers, each tested:
1. **Database**: `tenant_id` on every business table; composite `(tenant_id, id)` foreign keys so
   rows can only reference parents of the same tenant.
2. **Services**: every query filters by the tenant id from `@TenantId()`; another tenant's record
   is reported as `404 not_found`.
3. **API**: `TenantGuard` resolves the tenant before any handler runs. In Phase 1 it comes from the
   `X-Tenant-Id` header; from Day 4 it comes from the signed-in staff member's session.

Alternatives considered: Postgres row-level security (stronger, but adds session-variable plumbing
through Prisma; revisit before production) and a schema per tenant (heavy to migrate at scale).

## Consequences
- More columns and composite keys, slightly longer queries.
- A missing tenant filter is caught by the e2e isolation tests (checked: removing it fails 2 tests).
- **Until Day 4 the API is not secure**: the header can be set by anyone. Fine for a local
  prototype with synthetic data; must not be deployed publicly before sign-in exists.
