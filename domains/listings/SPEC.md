# Listings Domain — Concept Spec

**Domain:** `listings`
**Status:** Implemented (Design Reference: live schema in [migrations/](./migrations/), live API in [docs/api/](../../docs/api/README.md))
**Scope:** Mapping `1 canonical inventory item -> N marketplace listings`, translating item details & prices per channel, publishing/updating, and **fast cross-marketplace delisting** when a 1-of-1 item goes `Sale Pending` or `Sold`.

---

## 1. Problem Statement
Selling 1-of-1 unique items across 11+ marketplaces introduces two core operational risks:
1. **Cross-listing friction:** Re-typing titles, category attributes, condition grades, photos, and fee-adjusted prices across eBay, Discogs, Reverb, Etsy, Poshmark, Mercari, Depop, Grailed, Facebook Marketplace, OfferUp, and Craigslist.
2. **Double-selling:** When a 1-of-1 item sells on one marketplace, the system must pull every other active listing immediately—automatically where official APIs allow, and via urgent, zero-friction alerts where marketplaces are manual/native-only.

---

## 2. FOSS & Architecture Evaluation

| Concern | Chosen FOSS Tool / Pattern | Why (Swappability & Homelab Fit) |
| :--- | :--- | :--- |
| **Listing State & Mapping** | **PostgreSQL (`listings` schema)** | Strict separation from `inventory`; zero vendor lock-in; readable as a NocoDB read-only view alongside items. |
| **Async Job Queue & Retries** | **PostgreSQL-native queue** (`listings.sync_jobs` with `FOR UPDATE SKIP LOCKED` + `locked_until` visibility lease + `dead_letter`, or `pg-boss` [MIT]) | Uses existing Postgres (no Redis/RabbitMQ/Temporal needed for `<100` items), crash-safe via lease expiry, transactional with DB updates, swappable worker runtime. |
| **Sync Execution Model** | **Hybrid Edge-Triggered + Level-Triggered Reconciliation** *(Kubernetes / control-theory pattern)* | Edge events give instant delist/update speed (collapsing rapid edits into one deduplicated listing key); a periodic level-triggered sweep (`Observe -> Diff -> Act`) self-heals missed webhooks and out-of-band marketplace edits. |
| **Urgent Assisted Alerts** | **ntfy** (Apache 2.0 / GPLv2, self-hosted on homelab) | Instant phone/desktop push notifications for Tier 2 manual delist tasks (*"Sold on Reverb — delist on FB Marketplace & Craigslist now"*). |
| **Commercial Cross-Listers** *(Ruled Out)* | Vendoo, List Perfectly, Crosslist | Closed-source SaaS, recurring fees, no Discogs/Reverb/Postgres ownership. |

---

## 3. Execution Modes ("As Close to the Service as Possible")

Rather than forcing brittle browser scraping onto every marketplace, each channel listing runs in one of three explicit modes (configured per tenant + channel in `channels/`):

| Mode | Typical Marketplaces | How `listings` Operates |
| :--- | :--- | :--- |
| **`api`** | **eBay**, **Reverb**, **Discogs**, **Etsy** | Calls official REST APIs via `channels/` adapter for create, update, pause/delist, and inbound order/sale sync. |
| **`assisted`** *(Default for Tier 2)* | **OfferUp**, **Craigslist**, or any Tier 2 platform without opt-in automation | Generates a ready-to-paste **copy pack** (formatted text, fee-adjusted price, ordered photos, deep link) and fires urgent **ntfy** delist alerts when the item sells elsewhere. Zero ban risk. |
| **`automated`** *(Opt-in)* | **Facebook Marketplace**, **Poshmark**, **Mercari**, **Depop**, **Grailed** *(+ Swappa/Vinted)* | Uses Playwright connectors strictly gated by explicit tenant consent + per-platform pacing/cooldown ledgers. Cross-listing takes the active consented connection's mode and queues a `sync_job` instead of a manual task. |

---

## 4. Domain Boundaries

| Owns (`listings` schema) | Does NOT Own (Delegated) |
| :--- | :--- |
| `1 item -> N channel_listings` mapping (`external_listing_id`, URL, status) | Canonical item facts, photos, or base prices (`inventory`) |
| Channel copy/condition/price translation templates & fee-parity math | Marketplace OAuth tokens, HTTP clients, or Playwright selectors (`channels`) |
| Publish, update, pause, and delist job orchestration (`sync_jobs`) | Buyer offers, counter-offers, & auto-accept rules (`negotiation`) |
| Inbound sale reconciliation & cross-channel delist fan-out | Executing platform-specific HTTP/Playwright calls (`channels`) |
| Assisted-channel copy packs & manual delist checklists | Push notification delivery infrastructure (`ntfy` / homelab ops) |

---

## 5. Core Listing Invariants
- `UNIQUE (tenant_id, item_id, channel)` and partial `UNIQUE (channel, external_listing_id)` constraints preventing duplicate or cross-claimed listings.
- Idempotent `recordListingCreated` upsert preserving original `listed_at` timestamps.
- Pure category-aware description builders covering `book`, `clothing`, `electronics`, `music_media`, `music_gear`, and `general`.
- Category eligibility enforcement (for example, Discogs → `music_media`, Reverb → `music_gear`, Swappa → `electronics`).

---

## 6. Feature Spec Plan (`listings/features/`)

| # | Spec File | Status | Focus |
| :--- | :--- | :--- | :--- |
| 01 | [01-channel-listing-registry.md](features/01-channel-listing-registry.md) | **Implemented** | `listings.channel_listings` schema, lifecycle states, unique constraints, multi-tenant isolation, and NocoDB visibility view. |
| 02 | [02-copy-and-price-translation.md](features/02-copy-and-price-translation.md) | **Implemented** | Pure category-to-channel copy templates, condition grade mapping, and fee-aware ask/floor price translation. |
| 03 | [03-publish-and-update-pipeline.md](features/03-publish-and-update-pipeline.md) | **Implemented** | PostgreSQL-backed job queue (`sync_jobs`), consuming `inventory.outbox_events`, eligibility checks, retries, and stale-listing detection. |
| 04 | [04-sold-detection-and-delist-fanout.md](features/04-sold-detection-and-delist-fanout.md) | **Implemented** | 1-of-1 anti-double-sell engine: inbound sale reconciliation, atomic `inventory` lock, parallel API delists, and urgent `ntfy` alerts for assisted channels. |
| 05 | [05-assisted-channel-workflow.md](features/05-assisted-channel-workflow.md) | **Implemented** | First-class Tier 2 workflow: copy-pack export, quick URL binding, manual delist checklist, and relist reminders. |
