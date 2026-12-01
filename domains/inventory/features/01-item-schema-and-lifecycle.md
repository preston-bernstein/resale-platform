# Feature Spec 01 — Canonical Item Schema, Multi-Tenancy & 1-of-1 Lifecycle

**Domain:** `inventory`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL 16+ (`core` + `inventory` schemas) + NocoDB (external UI skin)
**Harvested From:** `resale-inventory` migrations `001`, `003`, `005`, `006`, `011`, `012`, `014` and `lib/transitions.ts`

---

## 1. Goal
Define the canonical, multi-tenant, tool-agnostic PostgreSQL schema for 1-of-1 unique resale items so that:
- Multiple sellers/tenants are isolated at the **database layer** (composite FKs + optional PostgreSQL Row-Level Security) without needing SQLite's repetitive tenant-matching triggers.
- Every vertical you sell on (books, clothing, electronics, vinyl/media for Discogs, music gear for Reverb, general vintage/used) has accurate fields and condition enums.
- Core invariants (money >= 0, immutable category, valid lifecycle state transitions, required fields on `Listed`/`Sold`) are enforced **in PostgreSQL**, regardless of whether writes come from NocoDB, scripts, or a future UI.

---

## 2. Multi-Tenant Foundation (`core` Schema)

Shared identity lives in a minimal `core` schema so `inventory`, `listings`, `negotiation`, and `channels` all reference the same tenant without cross-domain coupling.

### `core.tenants`

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `slug` | `TEXT` | `NOT NULL UNIQUE` (lowercase URL-safe identifier, e.g., `preston`) |
| `email` | `CITEXT` | `NOT NULL UNIQUE` (case-insensitive uniqueness, matches Authentik `X-authentik-email`) |
| `display_name` | `TEXT` | `NOT NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

> **Auth boundary:** No `password_hash` or session cookies in `core.tenants` by default—homelab SSO is delegated to Authentik forward-auth (or an isolated auth adapter if ever exposed publicly). A deterministic default tenant (`00000000-0000-4000-8000-000000000000`) can be seeded for clean migration from `resale-inventory`.

### Tenant Isolation Pattern (PostgreSQL Upgrade over SQLite)
PostgreSQL foreign key checks **bypass RLS**, **table owners bypass RLS by default**, and custom GUCs (`app.current_tenant_id`) are **`USERSET`** (a direct DB role could run `SET app.current_tenant_id = '<other>'`!). To close all three blind spots:
1. **`core.tenant_db_roles(db_role TEXT PRIMARY KEY, tenant_id UUID NOT NULL REFERENCES core.tenants(id))`** (owned & writable *only* by `resale_migrator`, with `FORCE RLS` policy `USING (db_role = current_user)`) binds each static operator role (e.g., `nocodb_tenant_preston`) to an unforgeable `current_user -> tenant_id` mapping without letting any tenant see other tenants' roles.
2. Helper function **`core.effective_tenant_id() RETURNS UUID`** (`SECURITY INVOKER STABLE`):
   - Checks `SELECT tenant_id FROM core.tenant_db_roles WHERE db_role = current_user` first—if found, **always returns that mapped `tenant_id` unconditionally** (ignoring any `SET app.current_tenant_id` attempt, and working cleanly for both direct logins and `SET LOCAL ROLE` in CI tests!).
   - Otherwise (for the pooled `resale_app` service role), returns `NULLIF(current_setting('app.current_tenant_id', true), '')::uuid` (always bound transaction-locally via `set_config('app.current_tenant_id', $1, true)`).
3. Every table in `inventory.*` carries `tenant_id UUID NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id)` — so NocoDB "+ Add Row" auto-fills `tenant_id` seamlessly without typing UUIDs!
4. `inventory.items` defines `UNIQUE (tenant_id, id)` and **every** composite PK/FK/index puts `tenant_id` on the leading edge (`(tenant_id, id)`, `(tenant_id, status)`).
5. Every child and satellite table references `FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT` — making cross-tenant "ghost references" **structurally impossible** (`foreign_key_violation`) and preventing accidental cascade wipes.
6. Every table runs **both** `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY` using `USING (tenant_id = core.effective_tenant_id()) WITH CHECK (tenant_id = core.effective_tenant_id())`, and **every view across all schemas MUST specify `WITH (security_invoker = true)`** (PostgreSQL 15+) so views never bypass RLS via view-owner privileges. Tables are owned by `resale_migrator` while all runtime roles (`resale_app`, `nocodb_tenant_*`) are non-owners.

---

## 3. Core & Satellite Tables (`inventory` Schema)

### 3.1 Core Table: `inventory.items`
One row = one unique physical 1-of-1 item owned by one tenant.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `internal_sku` | `TEXT` | `UNIQUE (tenant_id, internal_sku)` where non-null (e.g., `BIN-A3-042`) |
| `category` | `TEXT` | `NOT NULL CHECK (category IN ('book','clothing','electronics','music_media','music_gear','general'))` — **immutable after INSERT** via trigger |
| `title` | `TEXT` | `NOT NULL CHECK (length(trim(title)) > 0)` |
| `description` | `TEXT` | Canonical neutral description (marketplace templates adapt from this) |
| `status` | `TEXT` | `NOT NULL DEFAULT 'Unlisted'` — constrained enum (see §4) |
| `location_id` | `UUID` | Composite FK `(tenant_id, location_id) REFERENCES inventory.locations(tenant_id, id)` |
| `weight_oz` | `INTEGER` | `CHECK (weight_oz IS NULL OR weight_oz >= 0)` (shipping weight across all categories) |
| `length_in` / `width_in` / `height_in` | `NUMERIC(6,2)` | Optional package dimensions (`>= 0`) |
| `acquisition_cost_cents` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (acquisition_cost_cents >= 0)` |
| `acquisition_date` | `DATE` | `NOT NULL DEFAULT CURRENT_DATE` |
| `listing_price_cents` | `INTEGER` | `CHECK (listing_price_cents IS NULL OR listing_price_cents >= 0)` |
| `floor_price_cents` | `INTEGER` | `CHECK (floor_price_cents IS NULL OR floor_price_cents >= 0)` |
| `auto_accept_price_cents` | `INTEGER` | `CHECK (auto_accept_price_cents IS NULL OR auto_accept_price_cents >= 0)` |
| `sale_price_cents` | `INTEGER` | `CHECK (sale_price_cents IS NULL OR sale_price_cents >= 0)` — **immutable once `Sold`** via trigger |
| `sale_platform` | `TEXT` | `REFERENCES core.channels(id)` (strict canonical dropdown in NocoDB: `'ebay'`, `'reverb'`, `'discogs'`, `'etsy'`, `'poshmark'`, `'mercari'`, `'depop'`, `'grailed'`, `'fb_marketplace'`, `'offerup'`, `'craigslist'`, `'local_cash'`, `'other'`) — **immutable once `Sold`** |
| `sale_date` | `DATE` | Set on `Sold` — **immutable once `Sold`** |
| `notes` | `TEXT` | Private seller notes (flaws, provenance — never published) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` (auto-updated by trigger) |

#### Table-Level Invariants (`CHECK`)
1. `UNIQUE (tenant_id, id)` (supports composite FKs from all child/satellite tables)
2. `status NOT IN ('Listed', 'Sale Pending') OR listing_price_cents IS NOT NULL`
3. `status <> 'Sold' OR (sale_price_cents IS NOT NULL AND sale_date IS NOT NULL AND sale_platform IS NOT NULL)`
4. `floor_price_cents IS NULL OR listing_price_cents IS NULL OR floor_price_cents <= listing_price_cents`
5. `auto_accept_price_cents IS NULL OR floor_price_cents IS NULL OR auto_accept_price_cents >= floor_price_cents`
6. `auto_accept_price_cents IS NULL OR listing_price_cents IS NULL OR auto_accept_price_cents <= listing_price_cents`

---

### 3.2 Category Satellite Tables (Fowler Class Table Inheritance + JSONB Hybrid)

Follows Martin Fowler's **Class Table Inheritance** for high-frequency verticals where DB-enforced condition enums and relational vocabularies matter, paired with a **PostgreSQL `JSONB` escape hatch** (`general_details.attributes_json` with a `GIN` index) so oddball 1-of-1 items never require schema migrations. Every satellite has `item_id UUID PRIMARY KEY`, `tenant_id UUID NOT NULL DEFAULT core.effective_tenant_id()`, `FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT`, and a `BEFORE INSERT OR UPDATE` trigger verifying `items.category` matches the satellite.

| Satellite Table | Target Vertical / Channels | Key Columns | Independent Condition Enum |
| :--- | :--- | :--- | :--- |
| `inventory.book_details` | Books (eBay, Etsy, Amazon, etc.) | `isbn` (unique per tenant when non-null), `author`, `publisher`, `edition_notes` | `'Poor'`, `'Acceptable'`, `'Good'`, `'Very Good'`, `'Like New'` |
| `inventory.clothing_details` | Apparel (Poshmark, Depop, Grailed, Mercari, eBay) | `brand_id`, `size_label` (raw as-entered), `color_id`, `material_id`, `department_id`, 8 measurements (`pit_to_pit_in`..`hip_in`) | `'NWT'`, `'NWOT'`, `'EUC'`, `'GUC'`, `'Fair'` |
| `inventory.electronics_details` | Tech (eBay, Swappa, Mercari, FB) | `device_type`, `brand`, `model`, `serial_or_imei`, `processor`, `ram_gb`, `storage_gb`, `screen_size_in`, `battery_health_pct`, `battery_cycle_count`, `accessories_included` | `'New'`, `'Excellent'`, `'Good'`, `'Fair'`, `'For Parts'` |
| `inventory.music_media_details` | Vinyl / CDs / Cassettes (**Discogs**, eBay) | `discogs_release_id`, `artist`, `release_title`, `format`, `label`, `catalog_number`, `release_year`, `sleeve_condition` (Goldmine) | Goldmine media grade: `'M'`, `'NM'`, `'VG+'`, `'VG'`, `'G+'`, `'G'`, `'F'`, `'P'` |
| `inventory.music_gear_details` | Instruments / Audio (**Reverb**, eBay, FB, Craigslist) | `make`, `model`, `year_or_era`, `finish`, `serial_number`, `functional_notes`, `includes_case` | Reverb scale: `'Brand New'`, `'Mint'`, `'Excellent'`, `'Very Good'`, `'Good'`, `'Fair'`, `'Poor'`, `'Non Functioning'` |
| `inventory.general_details` | Vintage, home, collectibles (OfferUp, Craigslist, Etsy, FB) | `brand`, `model_or_maker`, `era_or_year`, `material`, `attributes_json` (`JSONB` escape hatch) | `'New'`, `'Like New'`, `'Very Good'`, `'Good'`, `'Acceptable'`, `'For Parts'` |

---

### 3.3 Seeded Controlled Vocabularies
- `inventory.vocab_terms` — `(id UUID PK, tenant_id UUID NOT NULL, kind TEXT CHECK (kind IN ('brand','color','material','department')), canonical_name CITEXT NOT NULL, UNIQUE (tenant_id, kind, canonical_name))`.
- Seeded per tenant via a reusable SQL function `inventory.seed_default_vocab(p_tenant_id UUID)` carrying forward the exact curated lists from `resale-inventory` migration `012`.

---

## 4. 1-of-1 Lifecycle State Machine (DB-Enforced)

Harvested from `resale-inventory/lib/transitions.ts` and enforced via a PostgreSQL `BEFORE UPDATE` trigger on `inventory.items`:

```mermaid
stateDiagram-v2
    [*] --> Unlisted
    Unlisted --> Listed
    Unlisted --> Donated
    Unlisted --> Discarded
    Listed --> Unlisted
    Listed --> SalePending: Offer accepted / hold
    Listed --> Removed
    Listed --> Donated
    Listed --> Discarded
    SalePending --> Listed: Buyer backed out
    SalePending --> Sold: Payment confirmed
    Sold --> [*]
    Removed --> [*]
    Donated --> [*]
    Discarded --> [*]
```

*Exact strings: `'Unlisted'`, `'Listed'`, `'Sale Pending'`, `'Sold'`, `'Removed'`, `'Donated'`, `'Discarded'`.*

---

## 5. NocoDB Integration & Multi-Tenant Boundary Rules

1. **Separate Metadata DB:** PostgreSQL hosts `resale` (domain schemas) and `nocodb_meta` (NocoDB internal UI state) as completely separate databases.
2. **Unforgeable `FORCE RLS` Inside NocoDB (Zero `BYPASSRLS`):** Each homelab tenant receives a dedicated non-owner Postgres role (`nocodb_tenant_<slug>`) registered in `core.tenant_db_roles`. Because `core.effective_tenant_id()` resolves `current_user` unconditionally before checking `app.current_tenant_id`, a NocoDB role cannot override its tenant even with `SET`, and `DEFAULT core.effective_tenant_id()` auto-populates `tenant_id` on new rows. *(Scale note: per-tenant NocoDB Bases work cleanly for ~1–5 household/homelab sellers; if scaling to a multi-user SaaS later, swap NocoDB for a tenant-aware frontend using `resale_app` + transaction-local `set_config`.)*
3. **No `DDL` and No Hard `DELETE` on Items:** `nocodb_tenant_*` roles receive `SELECT, INSERT, UPDATE` on `inventory.items` (**no `DDL`**, **no `DELETE`** on `items`—items retire via `'Removed'`/`'Discarded'` so live marketplace listings and audit trails can never be accidentally wiped). All `inventory` mutations from `listings`/`negotiation` flow through one narrow `inventory` transition module/function.

---

## 6. Acceptance Criteria
- [ ] Versioned SQL migration creates `core.tenants`, `core.tenant_db_roles`, `core.channels`, `core.effective_tenant_id()`, `inventory.items`, all 6 satellites (plus `GIN` index on `general_details.attributes_json`), `inventory.vocab_terms`, composite `ON DELETE RESTRICT` FKs, `FORCE ROW LEVEL SECURITY` policies, `WITH (security_invoker = true)` views, separate `resale_migrator` vs. non-owner `resale_app`/`nocodb_tenant_*` roles, and triggers (category immutability, satellite category match, status transition guard, `Sold` financial-field immutability, `updated_at`).
- [ ] Automated CI cross-tenant intrusion suite proves all 4 isolation modes on disposable Postgres: cross-tenant reads return `0` rows (including through all views!), cross-tenant updates affect `0` rows, `SET app.current_tenant_id` override attempts by `nocodb_tenant_*` are ignored, and cross-tenant child inserts fail hard with `foreign_key_violation`.
- [ ] Invalid transitions (`Sold` → `Listed`, `Unlisted` → `Sold`, editing `sale_price_cents` after `Sold`, changing `category`, or `floor_price_cents > listing_price_cents`) are rejected by PostgreSQL regardless of client.
- [ ] Docker Compose boots PostgreSQL + NocoDB locally with `nocodb_tenant_*` attached cleanly, zero DDL drift, and automatic `tenant_id` population on new rows.
