---
id: "0017"
status: accepted
tool: React PWA and signed ntfy actions
reason: Phone workflows need multi-step actions that raw table edits cannot do safely.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
recheck: 2027-06-01
---
# 0017: Companion Operator PWA & HMAC-Signed `ntfy` Quick-Actions

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** Platform Architecture

## Context

[ADR-0010](./0010-postgresql-force-rls-and-disposable-nocodb.md) established NocoDB as a disposable spreadsheet/gallery UI skin over PostgreSQL. In daily mobile operation, some workflows cannot run cleanly through raw table edits:

1. Mobile camera photo upload with mandatory server-side Sharp EXIF/GPS stripping.
2. Multi-table atomic actions (1-of-1 local pickup holds, OCC-guarded offer Accept/Counter/Decline with fee/profit cards, double-sale conflict resolution, OAuth PKCE connect).
3. Actionable `ntfy` push notifications on phones without embedding long-lived proxy secrets or session cookies inside notification payloads (which may transit APNs/FCM relays).

## Decision

1. **Hybrid UI split (`NocoDB` + `apps/web` Companion PWA):**
   - Keep NocoDB for bulk inventory table/gallery CRUD and ad-hoc filtering.
   - Add a lightweight, installable React + Vite + Tailwind PWA (`apps/web`) typed directly from `docs/openapi/operator-api.json` (`openapi-typescript`) with zero backend/SQL imports, packaged in a hardened non-root read-only Nginx container (`127.0.0.1:8083`).
   - Connect to the operator's existing external `ntfy` server by default (`NTFY_URL`/`NTFY_TOKEN`), demoting the bundled Compose `ntfy` container to an optional `local-ntfy` profile.
2. **Zero-secret HMAC-SHA256 `ntfy` 1-tap quick-actions:**
   - Safe, idempotent quick-actions (`reservation.release`, `manual_task.complete`) use short-lived HMAC-SHA256 signed tokens (`shared/src/generic/security/actionToken.ts`) derived via HKDF-SHA256 from `master_key` (or `NTFY_ACTION_SECRET`).
   - Tokens travel strictly in the JSON `POST /api/actions` body (never in URLs, reverse-proxy logs, or Referers) and are single-use replay-protected via `core.consumed_action_tokens` (`FORCE RLS`).
   - Irreversible financial decisions (Accept/Counter Offer, Mark Sold, Resolve Conflict) always open `view` deep-links in the Companion PWA behind Tailscale/Authentik.

## Alternatives Considered

- **Embedding `OPERATOR_API_SECRET` in `ntfy` action headers:** Rejected; exposes a long-lived tenant-wide credential to push relays and mobile notification caches.
- **Replacing NocoDB:** Deferred; keeping NocoDB avoids rebuilding full spreadsheet filtering/bulk editing while retaining full UI swappability.
- **Token in URL path (`/api/actions/:token`):** Rejected; leaks signed tokens into reverse-proxy access logs and hits Fastify's default parameter length limits.

## Consequences

- **Positive:** Safe 1-tap mobile notifications with zero long-lived secret exposure; full mobile-first intake/offer/Copy-Kit UX; live NocoDB ↔ PWA parity via `inventory.outbox_events`.
- **Negative:** Reverse proxies using forward-auth must allow `POST /api/actions` through without interactive browser cookies (documented in `deploy/reverse-proxy/`).

## Enforcement / Verification

- `shared/src/generic/security/actionToken.test.ts` (unit + `fast-check` round-trip property tests).
- `apps/worker/test/actionRoutes.integration.test.ts` (HMAC verification, 409 replay rejection, cross-tenant `FORCE RLS` isolation).
- `apps/web/src/app.test.tsx` + `npm run web:check` + Docker Live Stack Smoke Test (`scripts/smokeCompose.sh`).
