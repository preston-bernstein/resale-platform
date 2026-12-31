# Feature Spec 04 — Physical Storage & Fast Intake

**Domain:** `inventory`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`inventory.locations`) + Decoupled Intake command-line scripts + NocoDB CSV/Forms

---

## 1. Goal
Make getting a physical 1-of-1 item from your desk into `inventory` fast and finding it on a shelf when it sells effortless.

---

## 2. Physical Storage Locations (`inventory.locations`)

Simple self-referencing hierarchy (`Room` → `Shelf` → `Bin`) scoped per tenant:

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `code` | `TEXT` | `NOT NULL` — short human/QR code (for example, `CLOSET-A`, `BIN-04`, `VINYL-CRATE-2`) |
| `label` | `TEXT` | `NOT NULL` — friendly name |
| `parent_location_id` | `UUID` | Optional composite FK `(tenant_id, parent_location_id) REFERENCES inventory.locations(tenant_id, id) ON DELETE SET NULL` |
| `notes` | `TEXT` | Optional notes |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Constraints:** `UNIQUE (tenant_id, id)` and `UNIQUE (tenant_id, code)` (case-insensitive).
- **Usage:** Every `inventory.items` row links to `location_id` so picking a sold item takes seconds.

---

## 3. Decoupled Intake Tools (Zero Monolith Coupling)

Instead of burying external lookup APIs inside a custom frontend, intake tools are small, replaceable endpoints that accept an identifier and create or enrich a draft `Unlisted` row in `inventory`:

| Tool | Input | External Lookup (FOSS / Public API) | Populates |
| :--- | :--- | :--- | :--- |
| **Book ISBN Intake** | ISBN-10 / ISBN-13 (typed or barcode scan) | Open Library API / Google Books fallback | `items` (`category='book'`) + `book_details` (`isbn`, `author`, `publisher`) |
| **Discogs Media Intake** | Barcode (UPC/EAN) or Discogs Release ID / Matrix | Official Discogs Database API | `items` (`category='music_media'`) + `music_media_details` (`discogs_release_id`, `artist`, `release_title`, `format`, `label`, `catalog_number`, `release_year`) |
| **Manual / NocoDB Form Intake** | NocoDB Form view (mobile or desktop) | None | Any category (`clothing`, `electronics`, `music_gear`, `general`) using seeded `vocab_terms` |

---

## 4. CSV Import/Export

### NocoDB Native CSV
- NocoDB provides out-of-the-box CSV export/import for backups and bulk edits across `<100` items with zero custom code.

---

## 5. Acceptance Criteria
- [ ] `inventory.locations` supports nested codes (for example, Shelf → Bin) scoped per tenant with composite FKs.
- [ ] NocoDB displays location pickers cleanly on `inventory.items`.
- [ ] ISBN and Discogs barcode/release-ID lookups run as standalone intake adapters writing standard `inventory` records.
