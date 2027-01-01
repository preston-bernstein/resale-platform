# Channels Domain — Concept Spec

**Domain:** `channels`
**Status:** Implemented (Design Reference: live schema in [migrations/](./migrations/), live API in [docs/api/](../../docs/api/README.md))
**Scope:** Thin, isolated marketplace adapters, multi-tenant OAuth/credential storage, explicit consent & pacing gates, and verified webhook ingestion—keeping every proprietary marketplace quirk cleanly trapped at the edge of the system.

---

## 1. Architectural Grounding (Established Patterns)

1. **Anti-Corruption Layer (Eric Evans, DDD) & Ports/Adapters (Alistair Cockburn):** Each marketplace implements only the narrow port interfaces it natively supports (`ListingPort`, `NegotiationRulesPort`, `OfferApiPort`, `OrderSyncPort`) plus a static **Capability Descriptor**. Core domains (`inventory`, `listings`, `negotiation`) never see eBay XML, Reverb HAL+JSON, Discogs `User-Agent` headers, or Playwright DOM selectors.
2. **4-Tier Multi-Tenant OAuth2 Refresh Defense (WorkOS / Nango / OWASP):** Concurrent workers refreshing an expiring OAuth2 token can trigger provider refresh-token reuse detection and lock out a tenant. Defended via: (1) in-process `singleflight` coalescing, (2) proactive refresh-ahead at 80% TTL, (3) PostgreSQL CAS `token_version`, and (4) AEAD **envelope encryption** (AES-256-GCM + per-tenant wrapped DEK).
3. **Verify → Enqueue → Refetch Webhook Ingestion:** Capture raw unparsed bytes, verify cryptographic signature (ECDSA/HMAC timing-safe) + replay window, insert idempotently (`ON CONFLICT DO NOTHING`), return `202 Accepted` immediately, and treat the webhook as a **thin signal** to fetch authoritative state from the provider API.
4. **Per-Channel Bulkheads & Circuit Breakers (Michael Nygard, *Release It!*):** Each channel has isolated rate-limit pacing (honoring `Retry-After` & headers like `X-Discogs-Ratelimit-Remaining`) and an independent circuit breaker so one degraded marketplace never blocks others.

---

## 2. FOSS Evaluation for Channel Plumbing

| Concern | Chosen FOSS Tool / Pattern | Why |
| :--- | :--- | :--- |
| **Credential Encryption** | AEAD **AES-256-GCM** envelope encryption + PostgreSQL `channels.credentials` | Zero external Vault/KMS ops overhead on a homelab while supporting per-tenant wrapped DEKs. |
| **OAuth2 / API Orchestration** | Lightweight native adapters in TypeScript/Go *(optional future swap: **Nango** [Apache 2.0/ELv2])* | Only 4 official APIs (eBay, Reverb, Discogs, Etsy); custom thin HTTP adapters are simpler, zero extra containers, and support Discogs OAuth 1.0a & eBay Trading/Negotiation quirks cleanly. |
| **Opt-In Browser Automation** | **Playwright**, reached through the `stealth-sidecar` HTTP service (patchright) — strictly opt-in behind explicit tenant consent & pacing gates; dry-run by default | Optional Tier 2 automation where a tenant explicitly chooses `automated` over the safer `assisted` default. |

---

## 3. Master Marketplace Capability Matrix

| Channel | Tier | Default Mode | Auth Type | Listing Port | Level 0 Native Rules | Level 1 Offer API | Inbound Orders |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **eBay** | Tier 1 | `api` | OAuth 2.0 | Full (`api`) | Best Offer Auto-Accept / Auto-Decline | Best Offer + Sell Negotiation API | ECDSA Webhook + Poll |
| **Reverb** | Tier 1 | `api` | OAuth 2.0 / Token | Full (`api`) | `offers_enabled` | Full Offers API (get/accept/counter/decline) | Webhook + Poll |
| **Discogs** | Tier 1 | `api` | OAuth 1.0a / PAT | Full (`api`) | `allow_offers` | None (5-day native UI accept/decline) | Poll (60 req/min) |
| **Etsy** | Tier 1 | `api` (draft-first) | OAuth 2.0 PKCE + `x-api-key` | Full (`api`) | Assisted Make-an-Offer % hint | None (dashboard) | Poll / Webhook |
| **Poshmark** | Tier 2 | `assisted` *(opt-in `automated`)* | Session (if automated) | Assisted / Playwright | None | None (90-day 10% OTL ledger) | Manual / Assisted |
| **Mercari** | Tier 2 | `assisted` *(opt-in `automated`)* | Session (if automated) | Assisted / Playwright | Smart Pricing floor (assisted) | None | Manual / Assisted |
| **Depop** | Tier 2 | `assisted` *(opt-in `automated`)* | Session (if automated) | Assisted / Playwright | None | None (`non_binding` warning) | Manual / Assisted |
| **Grailed** | Tier 2 | `assisted` *(opt-in `automated`)* | Session (if automated) | Assisted / Playwright | None | None (`binding_instant`) | Manual / Assisted |
| **Facebook Marketplace** | Tier 2 | `assisted` *(opt-in `automated`)* | Session (if automated) | Assisted / Playwright + guarded inbox replies | None | None (Level 3 local chat + `local_pickup` reservation) | Manual (`Mark Sold`) |
| **OfferUp / Craigslist** | Tier 2 | `assisted` only | Native App | Copy-Pack + URL Bind | None | None (Level 3 local chat + `local_pickup` reservation) | Manual (`Mark Sold`) |

---

## 4. Feature Spec Plan (`channels/features/`)

| # | Spec File | Status | Focus |
| :--- | :--- | :--- | :--- |
| 01 | [01-adapter-ports-and-resilience.md](features/01-adapter-ports-and-resilience.md) | **Implemented** | Segregated port interfaces, capability descriptors, explicit consent/automation gates, circuit breakers, and persistent pacing ledgers. |
| 02 | [02-credentials-oauth-and-webhooks.md](features/02-credentials-oauth-and-webhooks.md) | **Implemented** | Multi-tenant `channels.connections` & envelope-encrypted `credentials`, singleflight + CAS `token_version` refresh, and verified `channels.inbound_webhooks`. |
| 03 | [03-channel-ebay.md](features/03-channel-ebay.md) | **Implemented** | eBay Inventory/Trading/Negotiation APIs, ECDSA Notification verification, sandbox-first workflow, and Level 0 + Level 1 negotiation. |
| 04 | [04-channel-reverb.md](features/04-channel-reverb.md) | **Implemented** | Reverb HAL+JSON API, OAuth2/Token auth, webhooks, `music_gear` 1:1 mapping, and Level 1 Offers API. |
| 05 | [05-channel-discogs.md](features/05-channel-discogs.md) | **Implemented** | Discogs REST API (60/min moving-average pacing, `User-Agent`), `music_media` Goldmine 1:1 mapping, and Level 0 `allow_offers`. |
| 06 | [06-channel-etsy.md](features/06-channel-etsy.md) | **Implemented** | Etsy Open API v3 (OAuth 2.0 PKCE + `x-api-key`), live-draft-first safety, and assisted Make-an-Offer threshold guidance. |
| 07 | [07-channel-tier2-fashion-and-general.md](features/07-channel-tier2-fashion-and-general.md) | **Implemented** | Poshmark, Mercari, Depop, Grailed, and Facebook Marketplace (+ optional Swappa/Vinted): native-first `assisted` defaults + opt-in gated sidecar-backed automation (unverified recipes). |
| 08 | [08-channel-local-classifieds.md](features/08-channel-local-classifieds.md) | **Implemented** | Facebook Marketplace opt-in listing and guarded inbox automation plus OfferUp and Craigslist copy-packs, expiry reminders, and `local_pickup` reservations. |
