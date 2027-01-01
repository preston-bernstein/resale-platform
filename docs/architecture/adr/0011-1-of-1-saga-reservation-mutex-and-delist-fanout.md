---
id: "0011"
status: accepted
tool: PostgreSQL reservation locks
reason: A 1-of-1 item must never sell twice, so one reservation lock guards every channel.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
recheck: 2027-06-01
---
# 0011: 1-of-1 Saga Reservation Mutex & Preemptive Delist Fan-Out

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Platform Architecture

## Context

Every item in the catalog is a **unique 1-of-1 physical piece** cross-listed across up to 15 channels (Tier 1 API marketplaces, Tier 2 assisted marketplaces, and local cash channels). Two buyers on different marketplaces can send offers or buy-now orders within milliseconds of each other. Selling the same physical item twice causes seller strikes, cancellations, and account bans.

## Decision

1. **PostgreSQL Partial-Unique Mutex (`negotiation.item_reservations`):**
   - At most **one** active reservation (`status IN ('holding', 'committed')`) may exist per `(tenant_id, item_id)` at any time, enforced atomically by a partial unique index in PostgreSQL.
2. **3-Step Reservation Saga (never hold DB locks across external HTTP):**
   - **Step 1 (Short DB Tx):** Acquire row in `negotiation.item_reservations` (`status = 'holding'`) and increment OCC version. If a conflict occurs, reject immediately (`already_reserved`).
   - **Step 2 (External HTTP):** Call marketplace API (`acceptOffer` / `endListing`).
   - **Step 3 (Short DB Tx):** On API success, commit reservation (`status = 'committed'`) and enqueue `priority = 1` delist fan-out jobs for all sibling listings; on API failure, release/compensate the reservation (`status = 'released'`).
3. **Priority-1 Delist Preemption:**
   - `listings.sync_jobs` claims `priority = 1` delist jobs ahead of all publish/reprice/poll jobs (`ORDER BY priority ASC, next_run_at ASC`).
   - Tier 2 assisted channels without public delist APIs immediately receive an urgent `ntfy` push alert + `listings.manual_tasks` card.
4. **Hard Policy Guardrails:**
   - `evaluateOffer` never auto-accepts when `itemHasActiveReservation === true` or when a buyer attaches any text message.

## Alternatives Considered

- **Optimistic post-hoc reconciliation only:** Unacceptable double-sale window when two offers arrive concurrently or auto-accept fires on two channels.
- **Holding `SELECT ... FOR UPDATE` across outbound marketplace HTTP calls:** Risks exhausting the connection pool and causing lock timeouts during slow marketplace APIs.

## Consequences

- **Positive:** Mathematically prevents double-accepting two offers for the same 1-of-1 item, even across concurrent workers. Zero long-lived DB locks during HTTP I/O.
- **Negative:** Requires explicit saga compensation (`released`) on failed outbound API calls and periodic expiry sweeping of stale holds (for example, local pickup holds).

## Enforcement / Verification

- Concurrent Saga Reservation mutex, compensation, OCC, and `offer_events` immutability verified in `domains/negotiation/test/negotiation.test.ts`.
- Property-based invariants verified across 600+ randomized offer scenarios in `domains/negotiation/test/policyEngine.prop.test.ts`.
- Preemptive `priority = 1` delist ordering verified in `domains/listings/test/listings.test.ts`.
