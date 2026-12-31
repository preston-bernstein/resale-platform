# Feature Spec 03 — Publish, Update & Hybrid Reconciliation Pipeline

**Domain:** `listings`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`listings.sync_jobs` with `SKIP LOCKED` + `locked_until` lease) + Lightweight Homelab Worker
**Goal:** Reliably publish drafts, propagate inventory edits with low latency, and **self-heal marketplace drift** via a periodic level-triggered reconciliation loop—without double-running concurrent jobs for the same listing or stranding work after worker crashes.

---

## 1. Architecture: Hybrid Edge-Triggered + Level-Triggered Sync

Pure edge-triggered sync silently drifts whenever a webhook drops, a homelab restarts, or you tweak a listing manually in the eBay/Reverb/Discogs app. Following established multi-channel sync architecture (control-theory / Kubernetes reconciliation pattern), `listings` combines two paths:

1. **Edge-Triggered Fast Path (Speed):** `inventory.outbox_events` and inbound webhooks enqueue a **deduplicated reconciliation job** for `(channel_listing_id)` immediately—collapsing 5 rapid price tweaks into 1 outbound push.
2. **Level-Triggered Anti-Entropy Loop (Correctness):** A periodic reconciliation sweep (for example, every 30–60 min for Tier 1 APIs) compares **`desired_state`** (computed from `inventory` + `listings`) against **`actual_remote_state`** on eBay, Reverb, Discogs, and Etsy—catching missed sales, externally ended listings, or out-of-band price drift automatically.

```text
inventory.outbox_events ──(edge fast path)──┐
                                            ▼
Periodic Anti-Entropy Sweep ──(level diff)──▶ listings.sync_jobs (deduped + SKIP LOCKED + lease)
                                                    │
                            ┌───────────────────────┼───────────────────────┐
                            ▼                       ▼                       ▼
                      Tier 1 (api)          Tier 2 (assisted)       Tier 2 (automated)
                  eBay/Reverb/Discogs/Etsy   Copy-pack + ntfy       Consent + Pacing Gate
```

---

## 2. Schema (`listings.sync_jobs`)

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` | `PRIMARY KEY` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `channel_listing_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, channel_listing_id)` |
| `job_type` | `TEXT` | `CHECK (job_type IN ('publish','reconcile','pause','resume','delist'))` |
| `priority` | `INTEGER` | `NOT NULL DEFAULT 10` (`1` = urgent `delist`/`pause`, `5` = `reconcile` price/details, `10` = `publish`) |
| `status` | `TEXT` | `CHECK (status IN ('pending','running','completed','awaiting_manual','dead_letter'))` |
| `idempotency_key` | `TEXT` | `UNIQUE` — prevents duplicate queued jobs for the same event/key |
| `locked_until` | `TIMESTAMPTZ` | **Visibility lease** (for example, `now() + interval '2 minutes'`) — if a worker crashes mid-API call, the job becomes reclaimable automatically. |
| `run_after` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` (supports exponential backoff & channel cooldowns) |
| `attempts` / `max_attempts` | `INTEGER` | Default `0` / `5`; exceeding `max_attempts` moves job to `dead_letter` + alerts via `ntfy` |
| `last_error` | `TEXT` | Secret-scrubbed error summary |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

### Critical Queue Indexes, Lease Reaper & Entity Serialization
- **Hot partial index:** `CREATE INDEX idx_sync_jobs_runnable ON listings.sync_jobs (priority ASC, run_after ASC) WHERE status IN ('pending','running');`
- **Per-listing serialization (Prevents Out-of-Order Races):** Partial unique index `UNIQUE (tenant_id, channel_listing_id) WHERE status = 'running'` ensures two workers **never** execute concurrent API writes against the exact same marketplace listing.
- **Expired-Lease Reaper (Prevents Crashed Jobs Blocking Urgent Delists):** At the start of each worker tick, reap expired leases first:
  ```sql
  UPDATE listings.sync_jobs
  SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'pending' END,
      locked_until = NULL
  WHERE status = 'running' AND locked_until < now();
  ```
  And the `SKIP LOCKED` dequeue query includes `AND NOT EXISTS (SELECT 1 FROM listings.sync_jobs r WHERE r.channel_listing_id = j.channel_listing_id AND r.status = 'running')` so competing jobs for a busy listing are skipped cleanly (if two concurrent workers still race into `23505` on the partial unique index, the losing worker retries dequeue).
- **RLS & Multi-Tenant Worker Dequeue:** `ENABLE` + `FORCE ROW LEVEL SECURITY` with leading `tenant_id` indexes. `resale_worker_dispatcher` runs the reaper and claims the next runnable `(id, tenant_id)` via `FOR UPDATE SKIP LOCKED` + `locked_until` lease, then executes all adapter/domain work inside a `resale_app` transaction pinned to that `tenant_id` (`set_config(..., true)`).

---

## 3. Event-to-Job Rules (Consuming `inventory.outbox_events`)

The `listings` consumer tracks `last_event_id` in `core.event_cursors` (`consumer_name = 'listings'`):

| Incoming Inventory Event | Action in `listings` |
| :--- | :--- |
| `item.listed` | For any `draft` channel listings marked for publish, enqueue `publish` (`priority = 10`). |
| `item.price_bounds_changed` / `item.details_updated` | Mark active listings `stale` and upsert a single deduplicated `reconcile` job (`priority = 5`) per active listing (computes fresh desired copy + fee-adjusted price at execution time!). |
| `item.sale_pending` | Enqueue high-priority `pause` (`priority = 1`) across all *other* active channels (Feature 04). |
| `item.sold` / `item.withdrawn` | Enqueue urgent `delist` (`priority = 1`) across all *other* active/paused channels (Feature 04). |

---

## 4. Safety Guards Before Execution
1. **Priority ordering:** `delist` and `pause` (`priority = 1`) ALWAYS preempt `reconcile` and `publish`.
2. **Per-channel isolation:** Workers pull jobs grouped/throttled per channel so a `429` rate limit on eBay never stalls Reverb, Discogs, or local `ntfy` alerts.
3. **Cooldown & pacing respect:** `ConnectorRateLimitedError` or `PoshmarkCooldownError` reschedules `run_after` to the channel's exact cooldown expiry without incrementing failure count toward `dead_letter`.
4. **Live-draft safety (Etsy / Sandbox eBay):** Draft/sandbox channels create drafts until promoted by the tenant.

---

## 5. Acceptance Criteria
- [ ] `listings.sync_jobs` executes `priority = 1` delists ahead of `publish`/`reconcile` and never runs two `running` jobs for the same `channel_listing_id` simultaneously.
- [ ] Simulated worker crash mid-job is automatically reclaimed once `locked_until` expires without stranding the listing.
- [ ] Rapid consecutive edits to an item collapse into a single `reconcile` push; periodic level-triggered sweep catches and heals simulated out-of-band remote price/status drift.
- [ ] Persistently failing jobs land in `dead_letter` with scrubbed `last_error` and fire an `ntfy` alert; `assisted` jobs transition cleanly to `awaiting_manual`.
