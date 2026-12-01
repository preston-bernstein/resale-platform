# Inventory Domain — Concept Spec

**Domain:** `inventory`
**Status:** Implemented (Design Reference — live schema in [migrations/](./migrations/), live API in [docs/api/](../../docs/api/README.md))
**Scope:** Multi-tenant canonical source of truth for `<100` active **1-of-1 unique resale items** per tenant running on an always-on local homelab.

---

## 1. Problem Statement
Managing 1-of-1 resale items across 11+ marketplaces requires a neutral source of truth for item metadata, category-specific condition grading, photos, physical bin location, cost basis, and price floors.

In `preston-bernstein/resale-inventory`, this lived inside a single Next.js + SQLite app tightly coupled to marketplace connectors, auth, and UI. In this architecture, **`inventory` is strictly separated** so you can swap out the UI, workers, or marketplace connectors independently without migrating data.

---

## 2. Locked FOSS Backbone: PostgreSQL + NocoDB

### Why This Won
- **You own the canonical schema:** All tables, constraints, enums, triggers, and migrations live in a dedicated PostgreSQL schema (`inventory`).
- **Zero-migration upgrade path:** **NocoDB (AGPLv3)** connects to PostgreSQL as an *external data source* and keeps its own metadata in a separate database (`nocodb_meta`). If you ever replace NocoDB with a custom UI or another tool, you turn off NocoDB and keep the exact same Postgres database untouched.
- **No business logic in the UI tool:** NocoDB provides the grid/form/Kanban operator UI, filtering, and CSV export. Data integrity lives in PostgreSQL (`CHECK` constraints & triggers), and cross-domain notifications flow through a PostgreSQL transactional outbox + `LISTEN/NOTIFY`.

### Alternatives Evaluated & Rejected
- **PocketBase (MIT):** Clean single binary, but migrating SQLite + PB-specific IDs/hooks later still requires an export step.
- **Homebox (AGPLv3):** Opinionated home-asset schema forces resale fields into generic key-value custom fields, leaking its model into downstream services.
- **InvenTree / Odoo / ERPNext / Medusa:** Heavyweight multi-quantity/warehouse ERPs built for wrong problem shape.
- **Directus:** BSL 1.1 (source-available, not pure OSI FOSS).

---

## 3. Domain Boundaries

| Owns (`inventory` schema) | Does NOT Own (Delegated) |
| :--- | :--- |
| Canonical `items` core + immutable `category` | Marketplace listing IDs, URLs, or channel copy (`listings`) |
| Category satellite detail tables & per-category condition enums | Platform-specific category IDs (`channels`) |
| Seeded vocabularies (`brands`, `colors`, `materials`, `departments`, etc.) | Buyer offers, counter-offers, & chat threads (`negotiation`) |
| `item_photos` metadata & clean relative media paths | Marketplace image upload retries/transforms (`channels`) |
| Physical storage `locations` (bin/shelf/box) + shipping weight/dims | Carrier labels & shipment tracking (future `fulfillment`) |
| Cost basis, `listing_price_cents`, `floor_price_cents`, `auto_accept_price_cents`, `price_history` | Native auto-accept/decline push execution (`negotiation` + `channels`) |
| 1-of-1 lifecycle state machine (`Unlisted` → `Sold`) + outbox events | Executing cross-marketplace delist calls (`listings` + `channels`) |

---

## 4. Harvested Concepts from `resale-inventory`
1. **Base `items` + Category Satellite Tables:** Keeps shared fields clean while letting each vertical (`book`, `clothing`, `electronics`, plus new `music_media` for Discogs, `music_gear` for Reverb, and `general`) enforce its own domain-accurate condition enum and attributes.
2. **Integer Cents + DB Invariants:** All monetary amounts stored as `INTEGER` cents with `>= 0` checks; DB-enforced state invariants (e.g., `Sold` requires `sale_price_cents`, `sale_date`, `sale_platform`; `category` immutable after insert).
3. **Proven 1-of-1 Lifecycle States:** `Unlisted`, `Listed`, `Sale Pending`, `Sold`, `Removed`, `Donated`, `Discarded` with explicit allowed transitions.
4. **Price History Audit Trail:** Append-only `price_history` table recording every `listing_price_cents` / `floor_price_cents` change.
5. **Seeded Controlled Vocabularies:** Lookup tables for brands, colors, materials, and departments so NocoDB forms stay clean and cross-listing maps cleanly.
6. **Lightweight Intake Companions:** Keep ISBN lookup and QR phone photo handoff as decoupled intake micro-tools writing to Postgres/API rather than monolithic UI code.

---

## 5. Feature Spec Plan (`inventory/features/`)

Each feature has its own focused spec doc:

| # | Spec File | Status | Focus |
| :--- | :--- | :--- | :--- |
| 01 | [01-item-schema-and-lifecycle.md](features/01-item-schema-and-lifecycle.md) | **Implemented** | Multi-tenant PostgreSQL `core.tenants` + `inventory` schema, category satellites, DB-enforced state transitions, seeded vocabularies, and NocoDB mount rules. |
| 02 | [02-media-and-photo-pipeline.md](features/02-media-and-photo-pipeline.md) | **Implemented** | Decoupled photo storage (homelab path / S3-compatible), `item_photos` ordering, client resize + QR phone handoff, and on-demand channel export presets. |
| 03 | [03-pricing-and-negotiation-bounds.md](features/03-pricing-and-negotiation-bounds.md) | **Implemented** | Cost basis, `listing_price_cents`, `floor_price_cents`, `auto_accept_price_cents`, automatic `price_history` audit trigger, and fee-aware net floor helper. |
| 04 | [04-physical-storage-and-intake.md](features/04-physical-storage-and-intake.md) | **Implemented** | Hierarchical bin/shelf `locations`, decoupled ISBN & Discogs lookup helpers, CSV import/export, and one-time SQLite migration from `resale-inventory`. |
| 05 | [05-inventory-events-and-hooks.md](features/05-inventory-events-and-hooks.md) | **Implemented** | Multi-tenant PostgreSQL transactional outbox + `LISTEN/NOTIFY` event contract (`item.ready_to_list`, `item.price_bounds_changed`, `item.sale_pending`, `item.sold`). |
