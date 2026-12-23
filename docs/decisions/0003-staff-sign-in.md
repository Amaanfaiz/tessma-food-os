# 0003: Staff sign-in for Phase 1 (local accounts, server-side sessions)

Date: 10 Dec 2026. Status: accepted for Phase 1; to revisit with the manager (open question 4).

## Context
Day 4 replaces the `X-Tenant-Id` header (anyone could send any tenant) with real staff sign-in
(FOS-005/006: basic sign-in, admin vs kitchen role). The blueprint asks for an OIDC-compatible
identity provider eventually, but an identity provider is a paid or hosted service that needs
the manager's approval. Phase 1 needs something secure now, with no new accounts or costs.

## Decision
- **Local staff accounts**: email + password, one tenant and one role (`admin` or `kitchen`) per
  account. Emails are unique across the platform in Phase 1.
- **Passwords** are hashed with **scrypt** from Node's own `crypto` module (no new dependency),
  OWASP parameters (N=2^15, r=8, p=3: 32 MiB per hash), a random salt per password, and the parameters stored in
  the hash so they can be raised later. 12–128 characters.
- **Sessions are server-side**: sign-in returns a random 256-bit token; the database stores only
  its SHA-256 hash, so a database leak does not leak usable sessions. Sessions last 12 hours and
  end at sign-out or when the account is deactivated.
- **The tenant comes from the session**, never from the request. `@TenantId()` now reads the
  signed-in user's tenant; services are unchanged and still filter every query by it.
- **Secure by default**: a global guard requires a signed-in user on every route; only routes
  marked `@Public()` (health, sign-in) skip it. `@Roles('admin')` limits a route to admins.
- **Brute force**: 5 failed sign-ins for the same email within 15 minutes → `429` for the rest of
  the window. In memory, so per API instance (fine for one instance; use Redis before scaling).
- **Same answer for every failed sign-in** ("Email or password is incorrect."), and unknown emails
  still run a hash, so responses don't reveal which emails exist.
- **Web**: the Next.js server keeps the token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in
  production) and sends it to the API as `Authorization: Bearer`. JavaScript in the browser can
  never read it. Next.js server actions check the request origin, which covers CSRF.
- **Audit**: sign-ins and every brand/location change are written to `audit_events`
  (who, what, when, which record).

## Alternatives considered
- **OIDC provider** (Auth0, Entra ID, Cognito…): the target for production; needs an account and
  approval. The guard is the only place that changes: it would validate the provider's token.
- **JWTs** instead of database sessions: no database lookup per request, but cannot be revoked
  before they expire, and deactivating a member of staff must take effect at once.
- **Argon2id**: OWASP's first choice, but needs a native dependency; scrypt is built in and also
  on OWASP's list.
- **First-party `@nestjs/authentication` and `@nestjs/throttler`**: listed in
  `apps/api/AGENTS.md`, but **not evaluated yet**. The hand-written parts are small and tested
  (guard, decorators, throttle). Follow-up: compare and switch if they cover server-side
  sessions; the throttler's shared storage would also replace the in-memory limit.

## Consequences
- One indexed lookup per request (by token hash).
- Demo accounts are created by the seed only when passwords are set in the git-ignored `.env`
  (`SEED_ADMIN_PASSWORD`, `SEED_KITCHEN_PASSWORD`, `SEED_DRIVER_PASSWORD`); no password is ever committed.
- Added later: accounts made by an admin, temporary passwords and changing your own ([ADR 0009](0009-staff-accounts-and-kitchen-access.md)).
- Not yet: resetting your own forgotten password, MFA, account lockout emails. These come with
  the identity provider. Customers have their own accounts ([ADR 0015](0015-customer-accounts.md)).
