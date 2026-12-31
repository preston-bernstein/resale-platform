# Feature Spec 05 — Assisted Channel Workflow (Tier 2 Native-First)

**Domain:** `listings`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`listings.manual_tasks`) + NocoDB Action View + `ntfy` + Copy-Pack command or endpoint
**Goal:** Make Tier 2 marketplaces with no open seller API (Facebook Marketplace, Craigslist, OfferUp, and optionally Mercari/Poshmark/Depop/Grailed) fast and reliable to manage **using each service's own native app/UI**—avoiding fragile bots and account bans.

---

## 1. Philosophy ("Closest to the Service")
For platforms without official APIs, automated browser bots frequently break on DOM changes, CAPTCHAs, and anti-bot checks. Because your catalog is `<100` active 1-of-1 items, a **zero-friction assisted workflow** is often faster, safer, and immune to ToS bans—while still letting you opt specific channels into `automated` mode later if desired.

---

## 2. Assisted Task Queue (`listings.manual_tasks`)

When a `sync_jobs` entry targets a channel in `execution_mode = 'assisted'`, the worker creates an actionable task instead of calling a bot:

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `channel_listing_id` | `UUID` | `NOT NULL` — composite FK to `listings.channel_listings` |
| `task_type` | `TEXT` | `CHECK (task_type IN ('publish','update_price','update_details','pause','delist','relist_reminder'))` |
| `urgency` | `TEXT` | `CHECK (urgency IN ('urgent','normal','low'))` (`delist` / `pause` = `urgent`) |
| `payload_snapshot` | `JSONB` | Frozen copy-pack: `{title, description, price_usd, condition, photo_urls[], action_url}` |
| `submitted_external_url` | `TEXT` | Optional live URL pasted by the operator when confirming an assisted `publish` task |
| `status` | `TEXT` | `CHECK (status IN ('open','completed','dismissed'))` |
| `completed_at` | `TIMESTAMPTZ` | Set when seller confirms completion |
| `reconciled_at` | `TIMESTAMPTZ` | Set exclusively by the `listings` worker once applied to `channel_listings` (never writable by NocoDB) |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Narrow NocoDB Write Boundary & Reliable Worker Handoff:** `nocodb_tenant_*` roles receive `SELECT` and column-scoped **`UPDATE (status, submitted_external_url, completed_at)`** on `listings.manual_tasks` ONLY (zero direct writes on `reconciled_at`, `listings.channel_listings`, or `listings.sync_jobs`!). An `AFTER UPDATE` trigger fires `pg_notify('manual_tasks', NEW.id::text)` when `status = 'completed' AND reconciled_at IS NULL` (paired with a 15s polling fallback), and the worker validates `submitted_external_url`, advances `listings.channel_listings` (`draft` → `active` or `delist_pending` → `delisted`), and stamps `reconciled_at = now()` inside one atomic transaction.

---

## 3. Core Operator Flows

### 3.1 Assisted Publish (Copy-Pack + URL Bind)
1. Seller marks an item to cross-list onto for example `fb_marketplace`, `craigslist`, `offerup`.
2. Worker generates `payload_snapshot` using Feature Spec 02 (`translateForChannel`)—ready-to-paste title, formatted description, fee-adjusted price (`0%` local!), and ordered photo folder/links.
3. Seller copies into the native marketplace app/web UI and posts.
4. Seller pastes the resulting live `external_url` back into NocoDB (or sets the `manual_tasks` row to `completed`) → `channel_listings.status` flips to `active` with `listed_at = now()`.

### 3.2 Assisted Delist (Urgent Anti-Double-Sell Checklist)
1. Item sells on eBay (or anywhere else).
2. Worker creates an `urgency = 'urgent'` `delist` task for every active `assisted` listing and fires an **ntfy** push notification with the direct `external_url`s as clickable action buttons.
3. Seller taps the link → deletes/marks sold in the native app → taps **"Confirm Delisted"** (NocoDB checkbox or 1-tap callback button).
4. `channel_listings.status` moves `delist_pending` → `delisted` with `delisted_at = now()`.
5. **Escalation nudge:** If an `urgent` delist task remains `open` after 15 minutes, a single reminder notification fires so nothing slips through the cracks.

### 3.3 Native Expiration / Relist Reminders
Platforms like **Craigslist** (7–45 day expiry depending on category) and **Facebook Marketplace** (renew prompts) expire listings natively. `listings` can optionally enqueue a `low`-urgency `relist_reminder` task based on `listed_at` age—keeping relisting inside the service's native UI.

---

## 4. Acceptance Criteria
- [ ] `listings.manual_tasks` deploys with multi-tenant composite FKs, RLS, and a clean NocoDB "Open Tasks" filtered view (sorted `urgent` first).
- [ ] Assisted `publish` tasks contain ready-to-paste channel copy, exact price, and ordered photo URLs.
- [ ] Assisted `delist` tasks trigger immediate **ntfy** push alerts with clickable `external_url` links and mark `channel_listings.status = 'delisted'` upon confirmation.
- [ ] Any channel can switch between `assisted` and `automated` (or `api`) per tenant without changing `inventory` or `channel_listings` schema.
