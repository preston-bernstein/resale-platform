# Feature Spec 02 — Multi-Tenant Connections, OAuth Refresh & Webhook Security

**Domain:** `channels`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`channels.connections`, `channels.credentials`, `channels.inbound_webhooks`) + `credential-crypto` (AEAD AES-256-GCM)
**Goal:** Store multi-tenant marketplace credentials with envelope encryption, eliminate OAuth2 refresh-token rotation races, and ingest third-party webhooks securely with raw-body signature verification and idempotency.

---

## 1. Schema: Connections & Envelope-Encrypted Credentials

### 1.1 `channels.connections`

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `channel` | `TEXT` | `NOT NULL` |
| `environment` | `TEXT` | `NOT NULL DEFAULT 'production' CHECK (environment IN ('sandbox','draft_only','production'))` |
| `execution_mode` | `TEXT` | `NOT NULL CHECK (execution_mode IN ('api','assisted','automated'))` |
| `status` | `TEXT` | `CHECK (status IN ('active','paused','action_required','disconnected'))` |
| `external_account_id` | `TEXT` | Shop/user ID on the marketplace |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- `UNIQUE (tenant_id, id)` and `UNIQUE (tenant_id, channel, environment)` + `FORCE ROW LEVEL SECURITY`.

### 1.2 `channels.credentials` (Envelope Encryption + CAS Refresh)

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `connection_id` | `UUID` | `PRIMARY KEY` — composite FK `(tenant_id, connection_id) REFERENCES channels.connections` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `auth_scheme` | `TEXT` | `'oauth2'`, `'oauth2_pkce'`, `'oauth1a'`, `'pat'`, `'session_cookie'` |
| `encrypted_payload` | `BYTEA` | AEAD AES-256-GCM ciphertext (`access_token`, `refresh_token`, etc.) encrypted with the connection's DEK via AEAD envelope encryption |
| `wrapped_dek` | `BYTEA` | Per-tenant/connection Data Encryption Key wrapped by homelab Master Key (`KEY_VERSION` tracked for zero-downtime key rotation!). **Master Key (KEK) must live outside DB backups** (Docker secret / systemd `LoadCredential` / offline password manager recovery—never bundled with `pg_dump`). |
| `key_version` | `INTEGER` | `NOT NULL DEFAULT 1` |
| `access_expires_at` | `TIMESTAMPTZ` | Nullable for PAT / OAuth 1.0a |
| **`token_version`** | **`INTEGER`** | **`NOT NULL DEFAULT 1`** — monotonic Compare-And-Swap (CAS) guard for OAuth2 refresh. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Access & RLS:** `ENABLE` + `FORCE ROW LEVEL SECURITY` scoped strictly to `resale_app` (`tenant_id = core.effective_tenant_id()`); `nocodb_tenant_*`, `resale_worker_dispatcher`, and `webhook_ingestor` have **zero permissions** on `channels.credentials`.

---

## 2. 4-Tier OAuth2 Refresh-Race Protection

Providers like **Etsy** (1-hour access tokens) and **eBay** rotate refresh tokens—two concurrent refresh calls can trigger token-reuse revocation and lock out a tenant.

1. **In-Process Singleflight:** Coalesce concurrent refresh requests inside the worker by key `oauth:${tenantId}:${connectionId}`.
2. **Proactive Refresh-Ahead Slider:** A lightweight scheduler refreshes tokens reaching **80% of lifespan** (for example, minute 48 of Etsy's 60-min token) so live sync jobs rarely hit expired tokens synchronously.
3. **Database CAS (`token_version`):**
   ```sql
   UPDATE channels.credentials
   SET encrypted_payload = $1, access_expires_at = $2, token_version = token_version + 1, updated_at = now()
   WHERE tenant_id = $3 AND connection_id = $4 AND token_version = $expected_version;
   ```
   If `0` rows updated, another worker already rotated the token—discard stale response and reload the winning token from Postgres.
4. **Graceful `invalid_grant` Recovery:** If an IdP rejects a refresh token, flip `channels.connections.status = 'action_required'`, scrub logs, and fire an `ntfy` alert prompting the tenant to re-authorize.

---

## 3. Verified Webhook Ingestion (`channels.webhook_endpoints` + `channels.inbound_webhooks`)

Follows the **Endpoint Resolve → Raw-Body Verify → Idempotent Enqueue → `202 Accepted` → Thin-Payload Refetch** pattern:

### 3.1 `channels.webhook_endpoints` (Narrow Verification Surface)

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `connection_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, connection_id) REFERENCES channels.connections ON DELETE RESTRICT` |
| `channel` | `TEXT` | `NOT NULL REFERENCES core.channels(id)` |
| `path_token` | `TEXT` | `NOT NULL UNIQUE` (unguessable 32-byte URL slug `/webhooks/{channel}/{path_token}` that deterministically resolves `tenant_id` & `connection_id`!) |
| `verification_secret` | `TEXT` | Optional per-endpoint webhook HMAC/token secret (strictly isolated from OAuth credentials!) |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` |

### 3.2 `channels.inbound_webhooks`

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` | `PRIMARY KEY` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `connection_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, connection_id)` |
| `channel` | `TEXT` | `NOT NULL REFERENCES core.channels(id)` |
| `external_event_id` | `TEXT` | `NOT NULL` — `UNIQUE (tenant_id, channel, external_event_id)` prevents double-processing. |
| `event_topic` | `TEXT` | Provider topic (for example, `ORDER_CONFIRMED`, `OFFER_CREATED`) |
| `raw_payload` | `JSONB` | Verified payload stored for audit/replay |
| `status` | `TEXT` | `'queued'`, `'processed'`, `'ignored'`, `'dead_letter'` |
| `received_at` / `processed_at` | `TIMESTAMPTZ` | Audit timestamps |

- **Wakeup + Polling Fallback:** `AFTER INSERT` trigger fires `pg_notify('inbound_webhooks', NEW.id::text)` so the private homelab worker reacts in milliseconds (with a 15s polling fallback).

### Ingestion Endpoint Rules (Isolated Low-Privilege Edge)
1. **Isolated Container & Least-Privilege Role (`webhook_ingestor`):** Public webhook ingress runs in its own minimal, unprivileged container (exposed via Cloudflare Tunnel / Tailscale Funnel, rate-limited at the edge) using `webhook_ingestor`, granted **ONLY**: `SELECT` on `channels.webhook_endpoints` (RLS policy `FOR SELECT TO webhook_ingestor USING (is_active = true)`), `INSERT` on `channels.inbound_webhooks` (RLS policy `FOR INSERT TO webhook_ingestor WITH CHECK (true)`), and `USAGE` on `channels.inbound_webhooks_id_seq`—zero access to `channels.credentials`, `inventory`, `listings`, or `negotiation`! *(Even if `verification_secret` were compromised on the public edge, the thin-payload refetch design limits blast radius strictly to triggering harmless authoritative API reads—never forging a sale or stealing OAuth tokens.)*
2. **Route & Raw Body Capture:** Resolve `(tenant_id, connection_id)` via active `path_token`; capture exact unparsed HTTP body bytes before JSON parsing (mandatory for cryptographic hash/ECDSA verification).
3. **Cryptographic Verification & Replay Guard:** Verify provider signature using timing-safe comparison (eBay ECDSA `x-ebay-signature` via cached app-level public key from `/commerce/notification/v1/public_key/{kid}`; Reverb registered `verification_secret`/HMAC) and reject stale timestamps outside `±5 minutes`.
4. **Immediate `202 Accepted`:** Execute `INSERT INTO channels.inbound_webhooks ... ON CONFLICT (tenant_id, channel, external_event_id) DO NOTHING` and return `202 Accepted` in `<50ms` (never risk provider timeouts).
5. **Thin-Payload Refetch & Lookback Overlap:** Async worker (running inside the private homelab network) treats the webhook as a *signal*, then calls the provider API to fetch authoritative current order/offer state. All Tier 1 order pollers (eBay, Reverb, Discogs, Etsy) apply a **15-minute lookback overlap window** (`last_poll_at - interval '15 minutes'`) paired with idempotent `UNIQUE (tenant_id, channel, external_order_id)` deduplication so provider indexing lag or clock skew never drops a sale.

---

## 4. Acceptance Criteria
- [ ] `channels.credentials` never stores plaintext tokens; key rotation works via `key_version` without re-authenticating tenants.
- [ ] Simulated concurrent OAuth2 refresh storm (10 parallel requests on an expired token) sends exactly **1** refresh request to the provider and increments `token_version` cleanly.
- [ ] Webhook endpoint rejects tampered bodies, invalid signatures, and stale timestamps (`>5 min`), deduplicates identical `external_event_id` deliveries, and returns `202 Accepted` before downstream work runs.
- [ ] `invalid_grant` transitions `connections.status = 'action_required'` and sends an `ntfy` reconnect prompt.
