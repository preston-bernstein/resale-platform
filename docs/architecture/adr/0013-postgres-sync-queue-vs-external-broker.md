---
id: "0013"
status: accepted
tool: PostgreSQL SKIP LOCKED queue
reason: A queue in PostgreSQL avoids a second stateful service on one homelab host.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
recheck: 2027-06-01
---
# 0013: PostgreSQL `SKIP LOCKED` Sync Queue over External Brokers

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Platform Architecture

## Context

Our platform runs background jobs for cross-listing publishing, preemptive `priority = 1` delist fan-out, drift reconciliation polling, OAuth token refresh, and Tier 2 notification dispatch for `< 100` active 1-of-1 items per tenant on a single homelab host.

## Decision

Use **PostgreSQL tables as our transactional outbox and job queue** (`inventory.outbox_events`, `listings.sync_jobs`, `channels.webhook_events`) with:
- `FOR UPDATE SKIP LOCKED` atomic lease claiming (`lease_token`, `lease_expires_at`).
- Strict priority ordering (`priority = 1` delists preempt everything else).
- Exponential backoff, provider cooldown rescheduling, expired-lease reaping, and secret-scrubbed dead-letter state (`dead_letter`).
- In-process `toad-scheduler` driving worker ticks inside `apps/worker`.

## Alternatives Considered

- **Redis + BullMQ / RabbitMQ / Kafka:** Adds an extra stateful container to back up, monitor, and secure, and breaks ACID atomicity between inventory state mutations (for example, marking an item `Sold`) and enqueuing sibling delist jobs (requiring a dual-write / separate outbox relay anyway).
- **OS `cron` scripts:** Cannot handle sub-second preemptive delist fan-out, lease expiration, or structured retries cleanly.

## Consequences

- **Positive:** Zero extra infrastructure containers; atomic transactional outbox + job insertion in the same PostgreSQL transaction as inventory/sale mutations; trivial observability via SQL and Prometheus metrics.
- **Negative:** Not suited for 10,000+ jobs/second throughput — which is orders of magnitude beyond our `< 100` active 1-of-1 item workload. If throughput ever grows 1,000x, `listings/src/syncQueue.ts` is isolated behind a single domain module.

## Enforcement / Verification

- Priority-1 preemption, expired-lease reaping, cooldown rescheduling, and DLQ secret scrubbing tested in `domains/listings/test/listings.test.ts`.
