# Feature Spec 04 — Physical Storage, Fast Intake & Legacy Migration

**Domain:** `inventory`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`inventory.locations`) + Decoupled Intake CLI/Scripts + NocoDB CSV/Forms
**Harvested From:** `resale-inventory` (`lib/isbn.ts`, CSV import/export, `data/inventory.db`)

---

## 1. Goal
Make getting a physical 1-of-1 item from your desk into `inventory` fast, finding it on a shelf when it sells effortless, and migrating your existing `resale-inventory` SQLite data clean and repeatable.

---

## 2. Physical Storage Locations (`inventory.locations`)

Simple self-referencing hierarchy (`Room` → `Shelf` → `Bin`) scoped per tenant:

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `code` | `TEXT` | `NOT NULL` — short human/QR code (e.g., `CLOSET-A`, `BIN-04`, `VINYL-CRATE-2`) |
| `label` | `TEXT` | `NOT NULL` — friendly name |
| `parent_location_id` | `UUID` | Optional composite FK `(tenant_id, parent_location_id) REFERENCES inventory.locations(tenant_id, id) ON DELETE SET NULL` |
| `notes` | `TEXT` | Optional notes |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Constraints:** `UNIQUE (tenant_id, id)` and `UNIQUE (tenant_id, code)` (case-insensitive).
- **Usage:** Every `inventory.items` row links to `location_id` so picking a sold item takes seconds.

---

## 3. Decoupled Intake Helpers (Zero Monolith Coupling)

Instead of burying external lookup APIs inside a custom frontend, intake helpers are tiny, replaceable scripts/endpoints that accept an identifier and create/enrich a draft `Unlisted` row in `inventory`:

| Helper | Input | External Lookup (FOSS / Public API) | Populates |
| :--- | :--- | :--- | :--- |
| **Book ISBN Intake** *(harvested from `lib/isbn.ts`)* | ISBN-10 / ISBN-13 (typed or barcode scan) | Open Library API / Google Books fallback | `items` (`category='book'`) + `book_details` (`isbn`, `author`, `publisher`) |
| **Discogs Media Intake** | Barcode (UPC/EAN) or Discogs Release ID / Matrix | Official Discogs Database API | `items` (`category='music_media'`) + `music_media_details` (`discogs_release_id`, `artist`, `release_title`, `format`, `label`, `catalog_number`, `release_year`) |
| **Manual / NocoDB Form Intake** | NocoDB Form view (mobile or desktop) | None | Any category (`clothing`, `electronics`, `music_gear`, `general`) using seeded `vocab_terms` |

---

## 4. CSV Import/Export & One-Time Migration from `resale-inventory`

### NocoDB Native CSV
- NocoDB provides out-of-the-box CSV export/import for backups and bulk edits across `<100` items with zero custom code.

### One-Time Migration Script (`scripts/migrate-from-legacy-sqlite`)
A clean, idempotent, read-only-source migration script to import existing data from `preston-bernstein/resale-inventory`'s SQLite file (`data/inventory.db`) + `data/photos/` into PostgreSQL:
1. Reads `tenants` → upserts into `core.tenants` (preserving UUIDs).
2. Reads `items`, `book_details`, `clothing_details`, `electronics_details`, `price_history`, `item_photos`, and vocab tables → inserts into PostgreSQL `inventory.*` inside a single transaction.
3. Copies photo files into the new `<tenant_id>/<item_id>/<photo_id>.jpg` layout without touching the legacy SQLite file or photos folder.
4. Verifies row counts and constraints (`items`, satellites, `price_history`, `item_photos`) before committing.

---

## 5. Acceptance Criteria
- [ ] `inventory.locations` supports nested codes (e.g., Shelf → Bin) scoped per tenant with composite FKs.
- [ ] NocoDB displays location pickers cleanly on `inventory.items`.
- [ ] ISBN and Discogs barcode/release-ID lookup helpers are specified as standalone intake scripts writing standard `inventory` records.
- [ ] Legacy SQLite migration script is idempotent, preserves item UUIDs & `price_history`, and never modifies the source `inventory.db`.
