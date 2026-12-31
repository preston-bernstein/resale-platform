# Feature Spec 05 — Inventory Events & Cross-Domain Outbox

**Domain:** `inventory`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL Transactional Outbox (`inventory.outbox_events`) + `LISTEN/NOTIFY`
**Goal:** Emit reliable, UI-agnostic domain events so `listings` and `negotiation` react to inventory changes without coupling to NocoDB.

---

## 1. Why Transactional Outbox + `LISTEN/NOTIFY` (Not NocoDB Webhooks)

Relying on NocoDB UI webhooks alone creates two flaws:
1. **Tight coupling:** Replacing NocoDB later breaks every downstream automation.
2. **Blind spots:** Edits made via intake scripts, SQL, or future apps never reach NocoDB webhooks.

By emitting events inside **PostgreSQL triggers** into an outbox table + firing `pg_notify('inventory_events', ...)`:
- **100% UI-agnostic:** Works identically whether an edit comes from NocoDB, an intake command-line tool, an API, or a future custom frontend.
- **Zero missed events:** Even if a downstream worker is offline during a homelab reboot, unprocessed rows remain safely in `inventory.outbox_events` and replay in order on restart.
- **Zero extra infrastructure:** No Kafka or RabbitMQ needed for `<100` items—PostgreSQL already handles it natively.

---

## 2. Schema (`inventory.outbox_events`)

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` | `PRIMARY KEY` (strict monotonic sequence per event) |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `aggregate_type` | `TEXT` | `NOT NULL DEFAULT 'item'` |
| `aggregate_id` | `UUID` | `NOT NULL` (`item_id`) |
| `event_type` | `TEXT` | `NOT NULL` (see Event Catalog in §3) |
| `payload` | `JSONB` | `NOT NULL` (compact snapshot of changed fields + key identifiers) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `processed_at` | `TIMESTAMPTZ` | Nullable — set by consumer/dispatcher or per-consumer cursor |

- **Consumer Cursor Pattern (Clean Cross-Schema Isolation):** Rather than letting downstream domains write into `inventory.*`, each consuming domain tracks its own `last_event_id BIGINT` cursor in shared `core.event_cursors(consumer_name TEXT PRIMARY KEY, last_event_id BIGINT NOT NULL DEFAULT 0, updated_at TIMESTAMPTZ)`. `inventory.outbox_events` stays strictly **read-only** to `listings` and `negotiation`, while pruning still safely checks `MIN(last_event_id)` across all active consumers.
- **Wakeup Optimization Only (`LISTEN/NOTIFY` Pitfall Guard):** `pg_notify('inventory_events', NEW.id::text)` is strictly fire-and-forget in memory—any signal fired during a worker restart or connection drop is lost. Workers **must** treat `LISTEN/NOTIFY` purely as a low-latency wakeup hint and always run a **polling fallback ticker** (every 10–30s) against `WHERE id > last_event_id` so zero events are ever missed.
- **Anti-Forgery & `FORCE RLS` Compatibility:** Trigger function `inventory.fn_emit_item_outbox()` runs as **`SECURITY DEFINER SET search_path = pg_catalog, inventory`** (owned by `resale_migrator`), with `FOR INSERT TO resale_migrator WITH CHECK (true)` on `inventory.outbox_events`. Runtime roles (`nocodb_tenant_*`, `resale_app`) have **zero direct `INSERT`/`UPDATE`/`DELETE`** on `inventory.outbox_events` so nobody can forge outbox events.
- **Multi-Tenant Worker Dequeue Pattern (Preserving `FORCE RLS`):** A narrow `resale_worker_dispatcher` role reads only unconsumed `(id, tenant_id)` pairs from `inventory.outbox_events` (via an explicit dispatcher `SELECT` policy) to discover which tenant has pending work; the worker then opens a `resale_app` transaction pinned via `set_config('app.current_tenant_id', $tenant_id, true)` so 100% of business processing runs strictly inside single-tenant `FORCE RLS`.
- **Indexing & Bloat Hygiene:** Index `(id)` and `(tenant_id, aggregate_id, id)` for fast cursor scans and per-item replay; prune consumed rows older than 90 days strictly below `MIN(last_event_id)` to keep MVCC table bloat minimal.

---

## 3. Core Event Catalog

Emitted automatically by PostgreSQL `AFTER INSERT / UPDATE / DELETE` triggers on `inventory.items` (and `inventory.item_photos`):

| `event_type` | Trigger Condition | Minimal `payload` | Primary Downstream Consumers |
| :--- | :--- | :--- | :--- |
| `item.created` | `INSERT` on `inventory.items` | `{item_id, category, status}` | Audit / optional enrichment |
| `item.listed` | `status` changes to `'Listed'` | `{item_id, listing_price_cents, floor_price_cents, auto_accept_price_cents}` | `listings/` (publish/sync), `negotiation/` (push native auto-rules) |
| `item.details_updated` | Title, description, condition, or photos change while `status = 'Listed'` | `{item_id, changed_fields[]}` | `listings/` (flag stale channel listings for update) |
| `item.price_bounds_changed` | Any of `listing_price_cents`, `floor_price_cents`, `auto_accept_price_cents` changes | `{item_id, old: {...}, new: {...}}` | `listings/` (update asking price), `negotiation/` (update native auto-accept/decline rules) |
| `item.sale_pending` | `status` changes to `'Sale Pending'` | `{item_id, previous_status}` | `listings/` (pause/hold other channels), `negotiation/` (halt/decline competing offers) |
| `item.sold` | `status` changes to `'Sold'` | `{item_id, sale_price_cents, sale_platform, sale_date}` | `listings/` (**immediate delist on all other marketplaces**), `negotiation/` (close open offers) |
| `item.withdrawn` | `status` changes to `'Unlisted'`, `'Removed'`, `'Donated'`, or `'Discarded'` from `'Listed'`/`'Sale Pending'` | `{item_id, new_status}` | `listings/` (delist everywhere), `negotiation/` (cancel offers) |
| `item.photo_deleted` | `DELETE` on `inventory.item_photos` | `{item_id, storage_key}` | Media GC worker (remove file from disk/S3) |

---

## 4. Boundary & Swappability Rules
- **Idempotency:** Every event carries its monotonic `id`; downstream consumers must handle re-reading an event safely (for example, delisting an already-delisted listing returns `{ ok: true }` or `not_found` without failing).
- **Retention:** Outbox rows older than 90 days (and strictly below `MIN(last_event_id)` across all active consumers) are safe for a periodic maintenance query to prune.
- **No business logic in triggers:** Triggers ONLY write facts to `inventory.outbox_events` and call `pg_notify`—they never make HTTP calls or depend on external extensions.

---

## 5. Acceptance Criteria
- [ ] `inventory.outbox_events` and `core.event_cursors` tables and `AFTER` triggers deploy cleanly in SQL migrations.
- [ ] Editing an item's status (`Listed` → `Sold`) or price bounds in NocoDB produces the exact expected outbox row + `pg_notify` signal inside the same transaction.
- [ ] A rolled-back transaction emits zero outbox rows and zero notifications.
- [ ] Two independent test consumers (`listings`, `negotiation`) can track separate cursors and replay missed events cleanly after simulated downtime.
