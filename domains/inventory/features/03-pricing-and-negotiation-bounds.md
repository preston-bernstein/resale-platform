# Feature Spec 03 — Pricing, Cost Basis & Negotiation Bounds

**Domain:** `inventory`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`inventory.items` pricing columns + `inventory.price_history` + audit trigger)
**Harvested From:** `resale-inventory` (`price_history`, integer-cent `money.ts`, DB non-negativity checks)

---

## 1. Goal
Give every 1-of-1 item a single, trustworthy set of **financial and negotiation guardrails** in `inventory` so that:
- You never accept an offer below your floor on any marketplace—even when fees differ wildly (e.g., 0% local Facebook/Craigslist vs. ~13% eBay vs. 20% Poshmark vs. ~8–9% Discogs/Reverb).
- Every price or floor change is automatically audited in `inventory.price_history`, whether edited in NocoDB, via script, or by a future UI.
- `negotiation/` and `channels/` can read these bounds and push native auto-accept / auto-decline rules as close to each marketplace as possible.

---

## 2. Canonical Pricing Model (On `inventory.items`)

All monetary values are stored in **integer cents (`INTEGER >= 0`)**—never floats.

| Field | Meaning | Consumed By |
| :--- | :--- | :--- |
| `acquisition_cost_cents` | What you paid to source the item (COGS) | Margin & net-profit reporting |
| `listing_price_cents` | Canonical baseline asking price (gross) | `listings/` default publish price (channels may adjust for fee parity) |
| `floor_price_cents` | Hard minimum acceptable price (gross baseline, or net target—see §4) | `negotiation/` auto-decline threshold & human counter-offer floor |
| `auto_accept_price_cents` | Optional price at or above which offers auto-accept | Pushed natively to marketplaces that support auto-accept (e.g., eBay Best Offer) |
| `sale_price_cents` | Actual final gross sale price (immutable once `Sold`) | Realized profit tracking |

### Ordering Invariants (Enforced in PostgreSQL)
```text
0 <= floor_price_cents <= auto_accept_price_cents <= listing_price_cents
```
*(Any optional bound may be `NULL`, meaning "manual review only / no auto-rule".)*

---

## 3. Automatic Price Audit Trail (`inventory.price_history`)

Upgrade over `resale-inventory`: instead of relying on the Next.js API route to remember to insert into `price_history`, a PostgreSQL **`AFTER UPDATE` trigger** logs every change automatically (so edits in NocoDB are audited too).

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL` |
| `item_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT` |
| `field_name` | `TEXT` | `NOT NULL CHECK (field_name IN ('listing_price_cents','floor_price_cents','auto_accept_price_cents'))` |
| `previous_cents` | `INTEGER` | Nullable (first time priced) |
| `new_cents` | `INTEGER` | Nullable (price cleared) |
| `changed_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- Trigger function `inventory.fn_log_price_history()` runs as **`SECURITY DEFINER SET search_path = pg_catalog, inventory`** (owned by `resale_migrator`), firing whenever `OLD.<field> IS DISTINCT FROM NEW.<field>` for any of the 3 price columns.
- **Anti-Forgery & `FORCE RLS` Compatibility:** Runtime roles (`nocodb_tenant_*`, `resale_app`) receive `SELECT`-only (zero direct `INSERT`/`UPDATE`/`DELETE`) on `inventory.price_history`. An explicit `FOR INSERT TO resale_migrator WITH CHECK (true)` RLS policy allows the `SECURITY DEFINER` trigger to write cleanly under `FORCE ROW LEVEL SECURITY` even on NocoDB connections where `app.current_tenant_id` is unset, while `SELECT` remains strictly tenant-isolated.
- **Immutability guard:** A `BEFORE UPDATE OR DELETE` trigger rejects mutations on `inventory.price_history` so pricing audit history cannot be rewritten or accidentally deleted.
- Indexed on `(tenant_id, item_id, changed_at DESC)`.

---

## 4. Gross vs. Net Floor Boundary (Avoiding Marketplace Leakage)

Different marketplaces take widely different cuts:
- **Local (Craigslist, OfferUp pickup, FB Marketplace pickup):** `0%`
- **Discogs / Reverb / Etsy / eBay / Mercari / Depop / Grailed / Poshmark:** roughly `~6.5%` to `20%` + payment processing.

**Clean boundary rule:**
- `inventory` stores your **canonical baseline gross prices** (`listing_price_cents`, `floor_price_cents`, `auto_accept_price_cents`) plus an optional `target_net_floor_cents` (`INTEGER CHECK >= 0`) if you prefer thinking in *"minimum cash in my pocket after fees"*.
- `inventory` does **not** hardcode marketplace fee tables. When `listings/` or `negotiation/` computes a channel-specific ask or auto-decline floor for Poshmark vs. local pickup, **those domains** apply the channel's fee schedule to `target_net_floor_cents` (or fall back to `floor_price_cents`).

---

## 5. NocoDB Usability Helper
Because typing/reading `4500` cents in a grid is error-prone during daily use:
- Expose a read-only PostgreSQL view (`inventory.items_usd_view` created **`WITH (security_invoker = true)`**) showing `listing_price_usd`, `floor_price_usd`, `auto_accept_price_usd`, and `estimated_gross_margin_usd` formatted cleanly in dollars while keeping integer cents as the single writable source of truth and preserving strict tenant RLS.

---

## 6. Acceptance Criteria
- [ ] PostgreSQL rejects any update violating `floor_price_cents <= auto_accept_price_cents <= listing_price_cents`.
- [ ] Updating `listing_price_cents`, `floor_price_cents`, or `auto_accept_price_cents` via NocoDB or SQL automatically inserts a row into `inventory.price_history`.
- [ ] `target_net_floor_cents` is supported cleanly without embedding any marketplace fee formulas inside the `inventory` schema.
- [ ] Price-bound updates trigger the outbox event specified in Feature Spec 05 (`item.price_bounds_changed`) so downstream negotiation rules stay in sync.
