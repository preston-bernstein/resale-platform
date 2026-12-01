# Feature Spec 02 — Copy, Condition & Fee-Aware Price Translation

**Domain:** `listings`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** Pure deterministic translation module + `listings.channel_fee_profiles` table
**Harvested From:** `resale-inventory/lib/connectors/listingContent.ts`

---

## 1. Goal
Convert one canonical `inventory` item (+ its category satellite) into channel-ready **title**, **description**, **condition grade**, **photo slice**, and **fee-adjusted asking price** without mutating `inventory` or leaking marketplace quirks back upstream.

---

## 2. Pure Translation Pipeline (`canonical item -> ChannelDraft`)

Every translation is a pure, side-effect-free function:
```text
translateForChannel(item, satelliteDetails, photos, channelProfile, overrides?) -> ChannelDraft
```

### 2.1 Title & Description Templates
- **Title truncation & rules:** Enforces per-channel character limits cleanly on word boundaries (e.g., eBay `80` chars, Poshmark `80`, Mercari `80`, Etsy `140`, Reverb `100`, Craigslist `70`).
- **Category-aware body synthesis** (harvested & extended from `listingContent.ts`):
  - `book` → Author, Publisher, ISBN, Condition.
  - `clothing` → Brand, Size (raw `size_label`), Color, Material, Measurements (non-null only), Condition.
  - `electronics` → Brand, Model, Specs, Battery Health (`!= null` so `0%` renders!), Accessories, Condition.
  - `music_media` → Artist, Release, Format, Label, Catalog #, Year, Media & Sleeve Goldmine grades.
  - `music_gear` → Make, Model, Year/Era, Finish, Functional Notes, Case included, Reverb condition.
  - `general` → Brand/Maker, Era, Material, flattened `attributes_json` key/value pairs, Condition.
- Canonical `items.description` is prepended; private `items.notes` is **never** included.

### 2.2 Condition Grade Crosswalk
Maps each category's canonical condition enum to the target channel's expected vocabulary (e.g., Clothing `'NWT'` → eBay `NEW_WITH_TAGS`, Mercari `New`, Facebook `New`; Electronics `'For Parts'` → eBay `FOR_PARTS_OR_NOT_WORKING`, Reverb `Non Functioning`). Where a channel has its own native scale (Discogs Goldmine, Reverb scale), `music_media` and `music_gear` pass through **1:1 natively** with zero lossy translation!

### 2.3 Photo Ordering & Cap
Preserves `inventory.item_photos.sort_order`, trims to the channel's maximum photo count (e.g., Mercari 12, Poshmark 16, eBay 24, Discogs/Reverb/FB limits), and attaches the channel's target image preset hint (handled at upload time by `channels/`).

---

## 3. Fee-Aware Price Parity (`listings.channel_fee_profiles`)

Because fees vary from `0%` (local pickup) to `20%` (Poshmark), tenants can configure optional per-channel fee profiles:

| Column | Type | Notes |
| :--- | :--- | :--- |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `channel` | `TEXT` | `NOT NULL` (`PRIMARY KEY (tenant_id, channel)`) |
| `fee_percent_bps` | `INTEGER` | Basis points (e.g., `2000` = 20.00% Poshmark, `1325` = 13.25% eBay, `800` = 8.00% Discogs, `0` = local) |
| `fixed_fee_cents` | `INTEGER` | Flat fee component (e.g., `30` or `40` cents payment fee, `295` Poshmark under-$15 flat fee rule) |
| `rounding_mode` | `TEXT` | `'nearest_dollar'`, `'dot_99'`, `'exact'` |
| `pricing_strategy` | `TEXT` | `'canonical_gross'` (use `listing_price_cents` as-is) OR `'net_parity'` (gross-up to protect net payout) |

### Gross-Up Formula (When `pricing_strategy = 'net_parity'`)
Given a target net amount $N$ (in cents), percentage fee rate $r = \text{fee\_percent\_bps} / 10000$, and fixed fee $F$:
$$\text{channel\_price\_cents} = \left\lceil \frac{N + F}{1 - r} \right\rceil$$
Applied identically when `negotiation/` computes a channel-specific gross floor from `inventory.items.target_net_floor_cents`!

---

## 4. Category Eligibility Matrix
Enforced before creating a draft or job (harvested from `UnsupportedCategoryError` in `resale-inventory`):
- **Discogs:** `music_media` only.
- **Reverb:** `music_gear` only.
- **Swappa (if enabled):** `electronics` only.
- **Poshmark / Depop / Grailed:** `clothing` (+ optional `general` accessories).
- **eBay / Mercari / Etsy / Facebook Marketplace / OfferUp / Craigslist:** broad multi-category (Etsy subject to vintage/handmade/craft eligibility flag).

---

## 5. Acceptance Criteria
- [ ] Pure `translateForChannel()` unit tests cover all 6 item categories and all target marketplaces with zero DB or network dependencies.
- [ ] `items.notes` is provably excluded from all generated channel copy.
- [ ] `0`-valued numeric fields (e.g., `battery_cycle_count = 0`) render accurately and are never dropped by falsy checks.
- [ ] `net_parity` price calculation is exact in integer cents and verified against fee edge cases (`0%` local, `20%` Poshmark, low-price flat fees).
