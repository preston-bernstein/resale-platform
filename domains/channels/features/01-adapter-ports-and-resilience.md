# Feature Spec 01 — Adapter Ports, Capability Descriptors & Resilience

**Domain:** `channels`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Harvested From:** `resale-inventory/lib/connectors/{types.ts,gate.ts,pacing.ts,scrub.ts}`
**Goal:** Define the narrow Hexagonal Port interfaces, explicit consent/automation gates, and Michael Nygard (*Release It!*) resilience guards shared across all marketplace adapters.

---

## 1. Segregated Port Interfaces (Hexagonal Architecture)

Rather than forcing every marketplace into one bloated interface with stubbed `NotImplemented` methods, each adapter exports a **Capability Descriptor** plus only the ports it genuinely implements:

```text
ChannelAdapter {
  id: ChannelId
  capabilities: {
    executionModes: ('api' | 'assisted' | 'automated')[]
    supportedCategories: Category[]
    negotiationLevel: 0 | 1 | 2 | 3
    supportsCounter: boolean
    supportsPause: boolean
    bindingMode: 'binding_instant' | 'binding_payment_pending' | 'non_binding'
  }
  listingPort?: ListingPort                 // create, update, pause, resume, delist, getRemoteState
  negotiationRulesPort?: NegotiationRulesPort // pushNativeRules(autoAccept, autoDecline, allowOffers)
  offerApiPort?: OfferApiPort               // listOffers, accept, counter, decline, sendProactiveOffer
  orderSyncPort?: OrderSyncPort             // fetchRecentOrders, verifyAndNormalizeWebhook
}
```

> **`getRemoteState(externalListingId)`** on `ListingPort` powers the **level-triggered anti-entropy reconciliation loop** in Domain 2 (`listings/features/03`)!

---

## 2. Typed Error Hierarchy & Secret Scrubbing (Harvested)
Carried forward verbatim from `resale-inventory/lib/connectors/types.ts` and `scrub.ts`:
- `ConnectorGatingError` (`missing_consent` | `connection_not_active` | `circuit_open`)
- `UnsupportedCategoryError` (non-retryable)
- `ConnectorNotConfiguredError` (missing env/key)
- `ConnectorRateLimitedError` (carries `retryAfterMs` for exact `sync_jobs.run_after` rescheduling!)
- `ChannelCooldownError` (generalized from `PoshmarkCooldownError`: `relist_cooldown` | `share_cap`)
- `ConnectorAuthRevokedError` (`invalid_grant` — flips connection to `action_required` + alerts via `ntfy`)
- `ConnectorPlatformError` (all raw messages pass through **`scrubSecrets()`** stripping Bearer tokens, OAuth secrets, cookies, and API keys before ever hitting PostgreSQL or logs!).

---

## 3. Explicit Consent & Automation Gate
Before *any* outbound write (`create`, `update`, `delist`, `acceptOffer`, or Playwright action):
1. Verify `channels.connections.status = 'active'` for `(tenant_id, connection_id)`.
2. For `automated` (Playwright) connections, verify an explicit, timestamped tenant consent record exists in `channels.automation_consents` (harvested from `resale-inventory` migration `008`)—otherwise throw `ConnectorGatingError('missing_consent')`.
3. Verify the channel's **Circuit Breaker** is not `open`.

---

## 4. Per-Channel Bulkheads, Persistent Pacing & Circuit Breakers

Upgrade over `resale-inventory`'s in-memory `rateLimit.ts` (which reset on process restarts):
- **Persistent Pacing & Cooldown Ledger (`channels.pacing_events`):**
  - Stores timestamped actions per `(tenant_id, connection_id, action_kind)` in PostgreSQL (e.g., `poshmark_delist` for 60-day relist cooldown, `poshmark_share` for 3500/24h cap, conservative windows for Depop/Mercari/Grailed). Survives homelab container restarts!
- **Adaptive Header Pacing:** API clients inspect `Retry-After` and provider headers (like `X-Discogs-Ratelimit-Remaining`) to throttle proactively before hitting `429`.
- **Circuit Breaker (`channels.connection_health`):** After `5` consecutive `5xx`/network failures on a channel connection, opens the circuit for an exponential cool-off (`1m` → `5m` → `15m`), allowing a single `half_open` probe before resuming—preventing one broken marketplace from wedging worker threads.

---

## 5. Acceptance Criteria
- [ ] Every channel adapter declares a typed `capabilities` descriptor validated against `listings` and `negotiation` contracts.
- [ ] `scrubSecrets()` unit tests prove OAuth tokens, API keys, and session cookies never appear in `last_error` or structured logs.
- [ ] `channels.pacing_events` persists cooldowns across worker restarts with multi-tenant composite FKs and `FORCE ROW LEVEL SECURITY`.
- [ ] Circuit breaker opens cleanly on repeated upstream `5xx` errors and recovers automatically via `half_open` probe.
