# API conventions

Every endpoint follows these rules. They are enforced by shared code in `apps/api/src/setup.ts`,
`src/common/` and `src/tenancy/`, and checked by the e2e tests.

## URLs
- Business endpoints are versioned: `/v1/...`. `GET /health` is unversioned (for hosting checks).
- Plural nouns, kebab-case, ids as path segments: `/v1/brands/:brandId`, later
  `/v1/brands/:brandId/products`.
- Interactive docs: `http://localhost:4000/docs` (OpenAPI JSON at `/docs-json`).

## Tenant
- Every `/v1` request names its tenant. **Phase 1:** header `X-Tenant-Id: <uuid>`.
  **This is not security** (anyone can send any id); Day 4 replaces it with the signed-in user's tenant.
- Missing or malformed → `400 tenant_required`. Unknown → `404 tenant_not_found`.
- A record belonging to another tenant is answered exactly like a missing one (`404 not_found`),
  so other businesses' ids can't be probed.

## Responses
- Success: `{ "data": ... }` (an object or an array). Lists are sorted by a documented field.
  Pagination (`?cursor=&limit=`) is added when a list can grow large.
- Tenant ids and internal fields are never returned.
- JSON field names are camelCase; dates are ISO 8601 UTC strings; money is integer pence with
  the field name ending in `Pence`.

## Errors
Always this shape, whatever went wrong:

```json
{ "error": { "code": "validation_failed", "message": "Some values are not valid.",
             "details": [{ "path": "name", "message": "Required." }] } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `validation_failed` | Input fails its Zod schema (`details` lists each problem) |
| 400 | `tenant_required` | No or malformed `X-Tenant-Id` |
| 404 | `tenant_not_found` | Tenant does not exist |
| 404 | `not_found` | Unknown route, or a record that doesn't exist **for this tenant** |
| 409 | *(Day 7+)* | Conflicts, e.g. product unavailable at checkout |
| 500 | `internal_error` | Anything unexpected. Logged on the server; no internals in the response |

Clients switch on `code`, never on `message` (messages may be reworded).

## Validation
- Declare a Zod schema on the parameter: `@Param('brandId', { schema: z.uuid() })`,
  `@Body({ schema: createBrandSchema })`. The global pipe validates and reports errors.
- The server is always the authority; client-side checks are only for fast feedback.

## Writes (from Day 4)
- `POST` creates (201), `PATCH` updates (200), `DELETE` removes (204).
- Checkout requires an `Idempotency-Key` header; a retry returns the original result.
