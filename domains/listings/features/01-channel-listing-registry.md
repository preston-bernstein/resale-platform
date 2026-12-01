# Feature Spec 01 — Channel Listing Registry

**Domain:** `listings`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`listings.channel_listings`) + NocoDB Read-Only Status View
**Harvested From:** `resale-inventory` (`item_platforms`, migration `009`, `lib/connectors/itemPlatformsWrite.ts`)

---

## 1. Goal
Track the exact state of every marketplace listing derived from a canonical `inventory.items` record (`1 item -> N channel listings`), enforcing multi-tenant isolation and preventing duplicate or hijacked external listing IDs.

---

## 2. Schema (`listings.channel_listings`)

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `item_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT` (prevents accidental item deletion from orphaning live marketplace listings!) |
| `channel` | `TEXT` | `NOT NULL` (e.g., `ebay`, `reverb`, `discogs`, `etsy`, `fb_marketplace`, `mercari`, `poshmark`, `depop`, `grailed`, `offerup`, `craigslist`) |
| `execution_mode` | `TEXT` | `NOT NULL CHECK (execution_mode IN ('api','assisted','automated'))` |
| `status` | `TEXT` | `NOT NULL DEFAULT 'draft'` (see §3) |
| `external_listing_id` | `TEXT` | Nullable until published; trimmed length `1..255` |
| `external_url` | `TEXT` | Direct URL to live listing (used for quick open & assisted delist) |
| `channel_price_cents` | `INTEGER` | `CHECK (channel_price_cents IS NULL OR channel_price_cents >= 0)` (fee-adjusted ask on this channel) |
| `channel_title` | `TEXT` | Optional per-channel title override (falls back to translated canonical title) |
| `synced_inventory_hash` | `TEXT` | SHA-256 hash of canonical fields last pushed (enables cheap stale-drift detection) |
| `listed_at` | `TIMESTAMPTZ` | First-listed timestamp (preserved across updates/re-syncs) |
| `delisted_at` | `TIMESTAMPTZ` | Set when cleanly ended/removed |
| `last_synced_at` | `TIMESTAMPTZ` | Last successful read/write with the marketplace |
| `last_error` | `TEXT` | Scrubbed error message if `status = 'error'` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

### Key Constraints & Indexes
- `UNIQUE (tenant_id, item_id, channel)` — at most one listing slot per item per marketplace.
- `UNIQUE (channel, external_listing_id) WHERE external_listing_id IS NOT NULL` — prevents two items (or tenants) from claiming the same external marketplace listing ID.
- `RLS` enabled on `tenant_id`.

---

## 3. Channel Listing Lifecycle States

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> queued: Publish requested
    draft --> active: Assisted URL bound
    queued --> active: Channel confirmed
    queued --> error: Publish failed
    error --> queued: Retry
    active --> stale: Inventory edited
    stale --> active: Update synced
    active --> paused: Item Sale Pending
    paused --> active: Hold released
    active --> delist_pending: Item Sold / Withdrawn
    paused --> delist_pending: Item Sold / Withdrawn
    delist_pending --> delisted: Confirmed removed
    active --> sold_here: Sold on this channel
    paused --> sold_here: Sale completed here
    delisted --> queued: Relist (if cooldown clear)
```

*Valid enum values:* `'draft'`, `'queued'`, `'active'`, `'stale'`, `'paused'`, `'delist_pending'`, `'delisted'`, `'sold_here'`, `'error'`.

---

## 4. NocoDB Operator Visibility
Expose a read-only PostgreSQL view `listings.item_channel_summary_view` created **`WITH (security_invoker = true)`** (granted `SELECT` to `nocodb_tenant_*`) showing each tenant's items alongside their active channels, live URLs, and any `delist_pending` or `error` flags—enforcing strict tenant `FORCE RLS` without giving NocoDB raw write access to break listing state machines.

---

## 5. Acceptance Criteria
- [ ] `listings` schema and `listings.channel_listings` deploy with composite tenant FKs, RLS, and unique constraints.
- [ ] Upsert logic preserves `listed_at` on re-sync/retry while updating `external_listing_id`, `external_url`, and `last_synced_at`.
- [ ] Duplicate `(channel, external_listing_id)` collisions fail loudly at PostgreSQL.
- [ ] `listings.item_channel_summary_view` surfaces live status and clickable listing URLs cleanly in NocoDB.
