# Feature Spec 02 — Native Rule Pushdown (Level 0: Closest to the Service)

**Domain:** `negotiation`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`negotiation.native_rule_sync`) + `inventory.outbox_events` Consumer
**Goal:** Push negotiation thresholds **directly into each marketplace's native server-side settings** whenever an item is listed or its price bounds change, so the service itself enforces auto-accept, auto-decline, and smart pricing with zero latency and zero homelab overhead.

---

## 1. Principle: Push Down Before Polling
If a marketplace can auto-decline lowballs or auto-accept strong offers on its own infrastructure, `negotiation` should configure that native rule directly rather than waiting for webhooks or running bots.

---

## 2. Per-Service Native Pushdown Mapping

| Channel | Native Service Setting | Mapped From | Sync Method |
| :--- | :--- | :--- | :--- |
| **eBay** | `BestOfferEnabled`, `BestOfferAutoAcceptPrice`, `MinimumBestOfferPrice` | `offers_enabled`, `channel_auto_accept_cents`, `channel_floor_cents` | **Automatic via eBay API** (`channels/ebay`) — verified against category's `getNegotiatedPricePolicies` first! |
| **Discogs** | `allow_offers` (`true` / `false`) | `offers_enabled AND channel_floor_cents < channel_price_cents` | **Automatic via Discogs Inventory API** (`channels/discogs`) |
| **Mercari** | Native **Smart Pricing** minimum floor | `channel_floor_cents` | **Assisted copy-pack** (or opt-in `automated` connector) — sets Mercari's built-in auto-drop floor |
| **Etsy** | Native **Make an Offer** max discount % (`floor((ask - floor) / ask * 100)`) | Derived from `channel_price_cents` & `channel_floor_cents` | **Assisted dashboard hint** (Etsy v3 API does not expose Make-an-Offer config yet) |
| **Reverb** | `offers_enabled` flag on listing | `offers_enabled` | **Automatic via Reverb API** (threshold evaluation handled in Level 1 via Reverb Offers API — see Feature 03) |

---

## 3. Schema (`negotiation.native_rule_sync`)

Tracks desired vs. pushed native rules per `channel_listing_id` so drift is always visible and retries are idempotent:

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `channel_listing_id` | `UUID` | `PRIMARY KEY` — composite FK `(tenant_id, channel_listing_id) REFERENCES listings.channel_listings` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `desired_offers_enabled` | `BOOLEAN` | `NOT NULL` |
| `desired_auto_accept_cents` | `INTEGER` | Nullable (channel gross cents) |
| `desired_auto_decline_cents` | `INTEGER` | Nullable (channel gross cents) |
| `applied_rules_json` | `JSONB` | Exact snapshot last confirmed by the marketplace (or confirmed by operator in assisted mode) |
| `sync_status` | `TEXT` | `CHECK (sync_status IN ('in_sync','pending_push','awaiting_manual','unsupported','error'))` |
| `last_pushed_at` | `TIMESTAMPTZ` | Last confirmed push |
| `last_error` | `TEXT` | Scrubbed error message |

---

## 4. Triggering & Sync Lifecycle
1. `negotiation` consumer reads `inventory.outbox_events` (using its own cursor `consumer_name = 'negotiation'` in `core.event_cursors`).
2. On `item.listed` or `item.price_bounds_changed`:
   - Recomputes fee-adjusted `desired_auto_accept_cents` and `desired_auto_decline_cents` for every `active` `channel_listing` of that item.
   - If desired differs from `applied_rules_json`:
     - **API-capable (eBay, Discogs, Reverb):** Marks `pending_push` and invokes the `channels/` native-rule setter.
     - **Assisted-only native rules (Mercari Smart Pricing, Etsy Make an Offer):** Marks `awaiting_manual` and emits a low-urgency note/checklist item with the exact dollar/percentage value to paste into the native UI.
     - **No native rules (FB Marketplace, OfferUp, Craigslist, Depop, Grailed):** Marks `unsupported` (handled cleanly by Levels 2 & 3).
3. On `item.sale_pending` or `item.sold`: skips rule pushdown (delist/pause takes precedence).

---

## 5. Acceptance Criteria
- [ ] Changing `floor_price_cents` or `auto_accept_price_cents` in NocoDB automatically updates `negotiation.native_rule_sync` for all active listings of that item.
- [ ] eBay listings push `BestOfferAutoAcceptPrice` and `MinimumBestOfferPrice` automatically (respecting category eligibility checks).
- [ ] Discogs listings toggle `allow_offers` automatically based on whether `floor < ask`.
- [ ] Re-running pushdown when desired == applied is a zero-API-call no-op.
