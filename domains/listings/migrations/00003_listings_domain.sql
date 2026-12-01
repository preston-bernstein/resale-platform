-- +goose Up
-- Migration 00003: Domain 2 (listings) — channel listing registry, fee profiles,
-- sync_jobs (SKIP LOCKED + lease + per-listing serialization), sale_conflicts,
-- manual_tasks (narrow NocoDB column UPDATE), and security_invoker summary view.

CREATE SCHEMA IF NOT EXISTS listings AUTHORIZATION resale_migrator;
GRANT USAGE ON SCHEMA listings TO resale_app, resale_worker_dispatcher, nocodb_tenant_group;

-- ============================================================================
-- 1. Channel Listing Registry (1 item -> N marketplace listings)
-- ============================================================================
CREATE TABLE listings.channel_listings (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  item_id               UUID        NOT NULL,
  channel               TEXT        NOT NULL REFERENCES core.channels(id),
  execution_mode        TEXT        NOT NULL CHECK (execution_mode IN ('api','assisted','automated')),
  status                TEXT        NOT NULL DEFAULT 'draft'
                                    CHECK (status IN ('draft','queued','active','stale','paused','delist_pending','delisted','sold_here','error')),
  external_listing_id   TEXT        CHECK (external_listing_id IS NULL OR length(trim(external_listing_id)) BETWEEN 1 AND 255),
  external_url          TEXT,
  channel_price_cents   INTEGER     CHECK (channel_price_cents IS NULL OR channel_price_cents >= 0),
  channel_title         TEXT,
  synced_inventory_hash TEXT,
  listed_at             TIMESTAMPTZ,
  delisted_at           TIMESTAMPTZ,
  last_synced_at        TIMESTAMPTZ,
  last_error            TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, item_id, channel),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE listings.channel_listings OWNER TO resale_migrator;

CREATE UNIQUE INDEX idx_channel_listings_external_id
  ON listings.channel_listings (channel, external_listing_id)
  WHERE external_listing_id IS NOT NULL;
CREATE INDEX idx_channel_listings_tenant_item   ON listings.channel_listings (tenant_id, item_id);
CREATE INDEX idx_channel_listings_tenant_status ON listings.channel_listings (tenant_id, status);

ALTER TABLE listings.channel_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings.channel_listings FORCE ROW LEVEL SECURITY;

CREATE POLICY channel_listings_tenant_isolation ON listings.channel_listings
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY channel_listings_nocodb_select ON listings.channel_listings
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON listings.channel_listings TO resale_app;
GRANT SELECT ON listings.channel_listings TO nocodb_tenant_group;

CREATE TRIGGER trg_channel_listings_updated_at
  BEFORE UPDATE ON listings.channel_listings
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- ============================================================================
-- 2. Channel Fee Profiles (fee-aware net-parity pricing)
-- ============================================================================
CREATE TABLE listings.channel_fee_profiles (
  tenant_id            UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel              TEXT        NOT NULL REFERENCES core.channels(id),
  fee_percent_bps      INTEGER     NOT NULL DEFAULT 0 CHECK (fee_percent_bps >= 0 AND fee_percent_bps < 10000),
  fixed_fee_cents      INTEGER     NOT NULL DEFAULT 0 CHECK (fixed_fee_cents >= 0),
  flat_fee_below_cents INTEGER     CHECK (flat_fee_below_cents IS NULL OR flat_fee_below_cents > 0),
  rounding_mode        TEXT        NOT NULL DEFAULT 'nearest_dollar' CHECK (rounding_mode IN ('nearest_dollar','dot_99','exact')),
  pricing_strategy     TEXT        NOT NULL DEFAULT 'canonical_gross' CHECK (pricing_strategy IN ('canonical_gross','net_parity')),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, channel)
);
ALTER TABLE listings.channel_fee_profiles OWNER TO resale_migrator;
ALTER TABLE listings.channel_fee_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings.channel_fee_profiles FORCE ROW LEVEL SECURITY;

CREATE POLICY channel_fee_profiles_tenant_isolation ON listings.channel_fee_profiles
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON listings.channel_fee_profiles TO resale_app, nocodb_tenant_group;

-- ============================================================================
-- 3. Sync Jobs Queue (SKIP LOCKED + visibility lease + per-listing serialization + DLQ)
-- ============================================================================
CREATE TABLE listings.sync_jobs (
  id                 BIGSERIAL   PRIMARY KEY,
  tenant_id          UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel_listing_id UUID        NOT NULL,
  job_type           TEXT        NOT NULL CHECK (job_type IN ('publish','reconcile','pause','resume','delist')),
  priority           INTEGER     NOT NULL DEFAULT 10 CHECK (priority >= 1),
  status             TEXT        NOT NULL DEFAULT 'pending'
                                 CHECK (status IN ('pending','running','completed','awaiting_manual','dead_letter')),
  idempotency_key    TEXT        NOT NULL,
  locked_until       TIMESTAMPTZ,
  run_after          TIMESTAMPTZ NOT NULL DEFAULT now(),
  attempts           INTEGER     NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts       INTEGER     NOT NULL DEFAULT 5 CHECK (max_attempts >= 1),
  last_error         TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, channel_listing_id)
    REFERENCES listings.channel_listings(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE listings.sync_jobs OWNER TO resale_migrator;

-- Tenant-scoped active-job idempotency (allows recurring healing once prior jobs finish)
CREATE UNIQUE INDEX idx_sync_jobs_active_idempotency
  ON listings.sync_jobs (tenant_id, idempotency_key)
  WHERE status IN ('pending','running');

-- Hot partial index for runnable jobs
CREATE INDEX idx_sync_jobs_runnable
  ON listings.sync_jobs (priority ASC, run_after ASC, id ASC)
  WHERE status IN ('pending','running');

-- Per-listing serialization: at most ONE running job per channel_listing at any instant
CREATE UNIQUE INDEX idx_sync_jobs_one_running_per_listing
  ON listings.sync_jobs (tenant_id, channel_listing_id)
  WHERE status = 'running';

ALTER TABLE listings.sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings.sync_jobs FORCE ROW LEVEL SECURITY;

CREATE POLICY sync_jobs_tenant_isolation ON listings.sync_jobs
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY sync_jobs_dispatcher_manage ON listings.sync_jobs
  FOR ALL TO resale_worker_dispatcher
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE ON listings.sync_jobs TO resale_app;
GRANT USAGE, SELECT ON SEQUENCE listings.sync_jobs_id_seq TO resale_app;
GRANT SELECT, UPDATE ON listings.sync_jobs TO resale_worker_dispatcher;

CREATE TRIGGER trg_sync_jobs_updated_at
  BEFORE UPDATE ON listings.sync_jobs
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- ============================================================================
-- 4. Double-Sale Conflict Log (Pat Helland "Apology" Record)
-- ============================================================================
CREATE TABLE listings.sale_conflicts (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  item_id           UUID        NOT NULL,
  winning_channel   TEXT        NOT NULL REFERENCES core.channels(id),
  conflicting_channel TEXT      NOT NULL REFERENCES core.channels(id),
  conflicting_order_ref TEXT,
  details           JSONB       NOT NULL DEFAULT '{}'::jsonb,
  resolved_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE listings.sale_conflicts OWNER TO resale_migrator;
CREATE INDEX idx_sale_conflicts_tenant_open ON listings.sale_conflicts (tenant_id, created_at DESC) WHERE resolved_at IS NULL;
ALTER TABLE listings.sale_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings.sale_conflicts FORCE ROW LEVEL SECURITY;

CREATE POLICY sale_conflicts_tenant_isolation ON listings.sale_conflicts
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY sale_conflicts_nocodb_select ON listings.sale_conflicts
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON listings.sale_conflicts TO resale_app;
GRANT SELECT ON listings.sale_conflicts TO nocodb_tenant_group;

-- ============================================================================
-- 5. Assisted Channel Manual Tasks (Narrow NocoDB Column-Scoped UPDATE!)
-- ============================================================================
CREATE TABLE listings.manual_tasks (
  id                     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel_listing_id     UUID        NOT NULL,
  task_type              TEXT        NOT NULL CHECK (task_type IN ('publish','update_price','update_details','pause','delist','relist_reminder')),
  urgency                TEXT        NOT NULL DEFAULT 'normal' CHECK (urgency IN ('urgent','normal','low')),
  payload_snapshot       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  submitted_external_url TEXT        CHECK (submitted_external_url IS NULL OR length(trim(submitted_external_url)) = 0 OR submitted_external_url ~* '^https?://'),
  status                 TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open','completed','dismissed')),
  completed_at           TIMESTAMPTZ,
  reconciled_at          TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, channel_listing_id)
    REFERENCES listings.channel_listings(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE listings.manual_tasks OWNER TO resale_migrator;

CREATE INDEX idx_manual_tasks_tenant_open
  ON listings.manual_tasks (tenant_id, urgency, created_at ASC)
  WHERE status = 'open';
CREATE INDEX idx_manual_tasks_unreconciled
  ON listings.manual_tasks (created_at ASC)
  WHERE status = 'completed' AND reconciled_at IS NULL;

ALTER TABLE listings.manual_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings.manual_tasks FORCE ROW LEVEL SECURITY;

CREATE POLICY manual_tasks_tenant_isolation ON listings.manual_tasks
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY manual_tasks_nocodb_access ON listings.manual_tasks
  FOR ALL TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY manual_tasks_dispatcher_select ON listings.manual_tasks
  FOR SELECT TO resale_worker_dispatcher
  USING (true);

GRANT SELECT, INSERT, UPDATE ON listings.manual_tasks TO resale_app;
-- Column-scoped UPDATE for NocoDB: cannot touch reconciled_at, task_type, or payload_snapshot!
GRANT SELECT, UPDATE (status, submitted_external_url, completed_at) ON listings.manual_tasks TO nocodb_tenant_group;
GRANT SELECT ON listings.manual_tasks TO resale_worker_dispatcher;

CREATE TRIGGER trg_manual_tasks_updated_at
  BEFORE UPDATE ON listings.manual_tasks
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- Notify worker when operator marks a manual task completed in NocoDB
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION listings.fn_notify_manual_task_completed()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'completed' AND NEW.reconciled_at IS NULL
     AND (OLD.status IS DISTINCT FROM 'completed') THEN
    PERFORM pg_notify('manual_tasks', NEW.id::text);
  END IF;
  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION listings.fn_notify_manual_task_completed() OWNER TO resale_migrator;

CREATE TRIGGER trg_manual_tasks_notify_completed
  AFTER UPDATE ON listings.manual_tasks
  FOR EACH ROW EXECUTE FUNCTION listings.fn_notify_manual_task_completed();

-- ============================================================================
-- 6. Read-Only NocoDB Visibility View (WITH security_invoker = true!)
-- ============================================================================
CREATE VIEW listings.item_channel_summary_view
  WITH (security_invoker = true) AS
SELECT
  cl.id AS channel_listing_id,
  cl.tenant_id,
  cl.item_id,
  i.title AS item_title,
  i.status AS item_status,
  cl.channel,
  cl.execution_mode,
  cl.status AS listing_status,
  cl.external_listing_id,
  cl.external_url,
  ROUND(cl.channel_price_cents / 100.0, 2) AS channel_price_usd,
  cl.listed_at,
  cl.delisted_at,
  cl.last_synced_at,
  cl.last_error
FROM listings.channel_listings cl
JOIN inventory.items i
  ON i.tenant_id = cl.tenant_id AND i.id = cl.item_id;

ALTER VIEW listings.item_channel_summary_view OWNER TO resale_migrator;
GRANT SELECT ON listings.item_channel_summary_view TO resale_app, nocodb_tenant_group;

-- +goose Down
DROP SCHEMA IF EXISTS listings CASCADE;
