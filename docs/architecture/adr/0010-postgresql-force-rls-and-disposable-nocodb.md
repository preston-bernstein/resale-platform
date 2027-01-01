---
id: "0010"
status: accepted
tool: PostgreSQL row-level security
reason: PostgreSQL enforces tenant isolation itself, so the UI skin stays replaceable.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
recheck: 2027-06-01
---
# 0010: PostgreSQL 18 `FORCE RLS` & Disposable NocoDB UI Skin

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Platform Architecture

## Context

We need a multi-tenant inventory, cross-listing, and negotiation system for `< 100` active 1-of-1 items per tenant where:
1. Operators get an immediate spreadsheet/gallery UI without building and maintaining a bespoke React CRUD front-end.
2. Vendor UI tools must never lock in our domain data or leak cross-tenant rows even if the UI layer is misconfigured.
3. Database invariants (price bounds, lifecycle transitions, `Sold` immutability) must hold regardless of whether writes originate from the UI, the worker, or direct SQL.

## Decision

1. **PostgreSQL 18 is the single canonical source of truth**, partitioned into 5 domain schemas (`core`, `inventory`, `listings`, `negotiation`, `channels`).
2. Every tenant-scoped table enables **both** `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` scoped by `core.current_tenant_id()`.
3. **NocoDB is strictly a disposable UI skin**:
   - NocoDB stores all its own UI metadata in a separate `nocodb_meta` database (`nocodb_meta_user`).
   - NocoDB connects to `resale` via a dedicated per-tenant pinned DB role mapped in `core.tenant_db_roles` (so `core.current_tenant_id()` resolves deterministically even without `SET LOCAL app.tenant_id`).
   - All read views use `WITH (security_invoker = true)` so RLS is never bypassed via view ownership.
   - Zero vendor columns, triggers, or tables are allowed inside `resale`.

## Alternatives Considered

- **Custom React/Next.js CRUD app:** High ongoing maintenance surface for a small single-operator homelab catalog; can still be added later without changing a single table.
- **Application-layer `WHERE tenant_id = $1` only:** Vulnerable to forgotten filters, NocoDB misconfiguration, and ad-hoc SQL queries.
- **SQLite per tenant:** Lacks concurrent `SKIP LOCKED` queues, native RLS, and multi-container access between `worker`, `webhook-ingress`, and `nocodb`.

## Consequences

- **Positive:** We can swap NocoDB for Baserow, Directus, or a bespoke UI in minutes with zero data migration. Cross-tenant isolation is enforced by the database engine itself.
- **Negative:** Every worker query must execute inside `withTenantTx` (`SET LOCAL app.tenant_id = ...`), and every new view must explicitly declare `WITH (security_invoker = true)`.

## Enforcement / Verification

- 4-mode cross-tenant RLS intrusion suite in `domains/inventory/test/inventory.test.ts` (tests `resale_app` with tenant A/B, unset session var, pinned NocoDB tenant role, and `security_invoker` views).
- Migration DDL verified via `npm run lint:sql` (Squawk).
