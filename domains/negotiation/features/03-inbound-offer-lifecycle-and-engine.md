# Feature Spec 03 — Offer Ledger, Reservations & Inbound Engine (Level 1 APIs)

**Domain:** `negotiation`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`negotiation.threads`, `negotiation.offer_events`, `negotiation.reservations`) + Tier 1 Offer APIs (Reverb, eBay) + `ntfy`
**Goal:** Record every negotiation round in an immutable ledger with Optimistic Concurrency Control (OCC), serialize competing 1-of-1 offers through a unified **Reservation Pattern**, and execute Reverb/eBay offer decisions with explicit Saga Pivot semantics.

---

## 1. Schema: Versioned Threads + Append-Only Offer Ledger

Instead of mutating a single offer row in place (which loses bargaining history and invites write-clobbering), negotiations split into two tables:

### 1.1 `negotiation.threads` (Session Aggregate with OCC)
One row per `(channel_listing, buyer)` negotiation conversation.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `item_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, item_id) REFERENCES inventory.items ON DELETE RESTRICT` |
| `channel_listing_id` | `UUID` | `NOT NULL` — composite FK to `listings.channel_listings ON DELETE RESTRICT` |
| `channel` | `TEXT` | `NOT NULL` |
| `external_thread_id` | `TEXT` | Platform offer/thread ID (`UNIQUE (tenant_id, channel, external_thread_id)` where non-null) |
| `buyer_handle` | `TEXT` | Platform username / local buyer label |
| `binding_mode` | `TEXT` | `CHECK (binding_mode IN ('binding_instant','binding_payment_pending','non_binding'))` |
| `status` | `TEXT` | `'open'`, `'awaiting_review'`, `'accepted'`, `'declined'`, `'expired'`, `'superseded_by_sale'` |
| `current_turn` | `TEXT` | `'seller'`, `'buyer'`, `'terminal'` |
| `round_count` | `INTEGER` | `NOT NULL DEFAULT 1` |
| `latest_buyer_offer_cents` | `INTEGER` | Denormalized quick-read from latest buyer event |
| `latest_seller_counter_cents` | `INTEGER` | Denormalized quick-read from latest seller event |
| `expires_at` | `TIMESTAMPTZ` | Current active offer expiration |
| **`version`** | **`INTEGER`** | **`NOT NULL DEFAULT 1`** — incremented on every state transition (`WHERE id = $1 AND version = $expected` for OCC!) |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

### 1.2 `negotiation.offer_events` (Immutable Append-Only Ledger)
Never updated or deleted (enforced by a PostgreSQL `BEFORE UPDATE OR DELETE` immutability trigger + `ON DELETE RESTRICT` on `thread_id`). Every proposal, counter, acceptance, decline, or expiration appends a new immutable row.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` | `PRIMARY KEY` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `thread_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, thread_id) REFERENCES negotiation.threads` |
| `idempotency_key` | `TEXT` | `NOT NULL` — `UNIQUE (tenant_id, idempotency_key)` prevents duplicate webhook/retry ingestion |
| `actor` | `TEXT` | `CHECK (actor IN ('buyer','seller_auto','seller_manual','system'))` |
| `event_type` | `TEXT` | `'offer_submitted'`, `'counter_sent'`, `'accepted'`, `'declined'`, `'expired'`, `'withdrawn'`, `'superseded'` |
| `amount_cents` | `INTEGER` | Nullable for non-price events (`expired`, `superseded`) |
| `estimated_net_cents` | `INTEGER` | Net payout after channel fees at event time |
| `buyer_message` | `TEXT` | Raw buyer note (non-empty forces `awaiting_review`) |
| `policy_rationale` | `TEXT` | Deterministic policy explanation (audit trail) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

---

## 2. Unified 1-of-1 Reservation Pattern (`negotiation.reservations`)

Replaces ad-hoc locks and separate local-hold tables with **one database-enforced Reservation primitive** (Chris Richardson / Martin Fowler Reservation Pattern):

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `item_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, item_id) REFERENCES inventory.items ON DELETE RESTRICT` |
| `thread_id` | `UUID` | Optional composite FK to `negotiation.threads ON DELETE RESTRICT` |
| `channel` | `TEXT` | Channel holding the reservation (`ebay`, `reverb`, `fb_marketplace`, etc.) |
| `kind` | `TEXT` | `CHECK (kind IN ('api_accept_inflight','payment_pending','local_pickup'))` |
| `agreed_price_cents` | `INTEGER` | `CHECK (agreed_price_cents IS NULL OR agreed_price_cents >= 0)` |
| `status` | `TEXT` | `CHECK (status IN ('active','converted_sold','released','expired'))` |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` (`+60s` for `api_accept_inflight`, `+48h` for `payment_pending`, `+2h` default for `local_pickup`) |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **The 1-of-1 Structural Mutex:**
  ```sql
  CREATE UNIQUE INDEX idx_reservations_one_active_per_item
    ON negotiation.reservations (tenant_id, item_id)
    WHERE status = 'active';
  ```
  Two concurrent workers trying to accept offers on eBay and Reverb at the exact same millisecond cannot both insert an `active` reservation—PostgreSQL enforces mutual exclusion atomically.
- **RLS:** `ENABLE` + `FORCE ROW LEVEL SECURITY` on all three tables with leading `tenant_id` indexes.

---

## 3. Inbound Offer Engine & Saga Pivot Protocol (Level 1: Reverb & eBay)

```mermaid
flowchart LR
    In["Webhook / Poll<br/>(Reverb / eBay)"] --> App["Append offer_events<br/>(idempotent) + bump thread OCC version"]
    App --> Eval["Evaluate Policy Bands<br/>(Feature Spec 01)"]
    Eval -->|Band 1 + No Note| Res["Compensatable:<br/>Insert active Reservation (60s)<br/>+ Item Sale Pending"]
    Res --> Pivot["PIVOT STEP:<br/>channels.acceptOffer()"]
    Pivot -->|Success| Done["Retriable:<br/>Convert Reservation / Sold<br/>+ Supersede Competing Threads"]
    Pivot -->|API Fail/Retracted| Comp["Compensate:<br/>Release Reservation<br/>+ Revert Sale Pending -> Listed"]
    Eval -->|Band 2 Auto-Counter| Ctr["Send Counter via API<br/>+ Append counter_sent"]
    Eval -->|Band 2 Manual / Buyer Note| Rev["Set awaiting_review<br/>+ ntfy Decision Card"]
    Eval -->|Band 3 Below Floor| Dec["Decline via API<br/>+ Append declined"]
```

### Handling Concurrency & Competing Offers
- **Active Reservation / Non-`Listed` Guard:** Any inbound offer arriving while an active `Reservation` exists (for example, a local buyer is en route) or `inventory.items.status != 'Listed'` is **never** auto-accepted; it is logged and held in `awaiting_review` (or auto-declined once `Sold`).
- **OCC conflict:** If buyer and seller act simultaneously, `UPDATE negotiation.threads ... WHERE id = $1 AND version = $expected` affects `0` rows → worker reloads latest thread state and re-evaluates cleanly instead of clobbering.
- **Competing cross-channel offers:** If an item has `2+` `open` threads across different channels (for example, eBay and Reverb), fire an `ntfy` comparison alert showing **net payout after fees** for each so the seller can pick the highest-net buyer.
- **Expiration sweeper:** A periodic job checks `reservations WHERE status = 'active' AND expires_at < now()` so crashed `api_accept_inflight` locks or ghosted holds never strand an item in `Sale Pending`.

---

## 4. Acceptance Criteria
- [ ] `threads`, `offer_events`, and `reservations` deploy with composite `(tenant_id, ...)` FKs, `FORCE ROW LEVEL SECURITY`, and leading `tenant_id` indexes.
- [ ] Concurrent auto-accept test (Reverb + eBay for the same 1-of-1 item) allows exactly **one** `active` reservation; the loser fails cleanly on unique constraint and does not call `acceptOffer`.
- [ ] Simultaneous buyer/seller writes trigger OCC version conflict and safely re-evaluate without data loss.
- [ ] Any non-empty `buyer_message` forces `awaiting_review` + `ntfy` alert.
- [ ] Failed external `acceptOffer` runs compensation (releases reservation, reverts `Sale Pending` → `Listed`).
