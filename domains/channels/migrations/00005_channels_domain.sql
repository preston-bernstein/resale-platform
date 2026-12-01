-- +goose Up
-- Migration 00005: Domain 4 (channels) — connections, envelope-encrypted credentials (CAS token_version),
-- explicit automation consents, persistent pacing ledger, circuit breaker health,
-- least-privilege webhook ingress tables, and idempotent processed_orders.

CREATE SCHEMA IF NOT EXISTS channels AUTHORIZATION resale_migrator;
GRANT USAGE ON SCHEMA channels TO resale_app, resale_worker_dispatcher, webhook_ingestor, nocodb_tenant_group;

-- ============================================================================
-- 1. Marketplace Connections
-- ============================================================================
CREATE TABLE channels.connections (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel             TEXT        NOT NULL REFERENCES core.channels(id),
  environment         TEXT        NOT NULL DEFAULT 'production' CHECK (environment IN ('sandbox','draft_only','production')),
  execution_mode      TEXT        NOT NULL CHECK (execution_mode IN ('api','assisted','automated')),
  status              TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','action_required','disconnected')),
  external_account_id TEXT,
  metadata_json       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, channel, environment)
);
ALTER TABLE channels.connections OWNER TO resale_migrator;
ALTER TABLE channels.connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.connections FORCE ROW LEVEL SECURITY;

CREATE POLICY connections_tenant_isolation ON channels.connections
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY connections_nocodb_select ON channels.connections
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON channels.connections TO resale_app;
GRANT SELECT ON channels.connections TO nocodb_tenant_group;

CREATE TRIGGER trg_connections_updated_at
  BEFORE UPDATE ON channels.connections
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- ============================================================================
-- 2. Envelope-Encrypted Credentials (resale_app ONLY; ZERO NocoDB/webhook/dispatcher access!)
-- ============================================================================
CREATE TABLE channels.credentials (
  connection_id     UUID        PRIMARY KEY,
  tenant_id         UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  auth_scheme       TEXT        NOT NULL CHECK (auth_scheme IN ('oauth2','oauth2_pkce','oauth1a','pat','session_cookie')),
  encrypted_payload BYTEA       NOT NULL,
  wrapped_dek       BYTEA       NOT NULL,
  key_version       INTEGER     NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  access_expires_at TIMESTAMPTZ,
  token_version     INTEGER     NOT NULL DEFAULT 1 CHECK (token_version >= 1),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

  FOREIGN KEY (tenant_id, connection_id) REFERENCES channels.connections(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE channels.credentials OWNER TO resale_migrator;
CREATE INDEX idx_credentials_expiry ON channels.credentials (access_expires_at) WHERE access_expires_at IS NOT NULL;
ALTER TABLE channels.credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.credentials FORCE ROW LEVEL SECURITY;

CREATE POLICY credentials_app_only ON channels.credentials
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

-- Strictly resale_app ONLY! Zero grants to nocodb_tenant_group, resale_worker_dispatcher, or webhook_ingestor.
GRANT SELECT, INSERT, UPDATE ON channels.credentials TO resale_app;

-- ============================================================================
-- 3. Explicit Automation Consent Gate (Harvested from resale-inventory 008)
-- ============================================================================
CREATE TABLE channels.automation_consents (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  connection_id UUID        NOT NULL,
  disclosure_version TEXT   NOT NULL,
  consented_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at    TIMESTAMPTZ,
  FOREIGN KEY (tenant_id, connection_id) REFERENCES channels.connections(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE channels.automation_consents OWNER TO resale_migrator;
CREATE INDEX idx_consents_active ON channels.automation_consents (tenant_id, connection_id) WHERE revoked_at IS NULL;
ALTER TABLE channels.automation_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.automation_consents FORCE ROW LEVEL SECURITY;

CREATE POLICY consents_tenant_isolation ON channels.automation_consents
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON channels.automation_consents TO resale_app;

-- ============================================================================
-- 4. Persistent Pacing & Cooldown Ledger (Survives homelab restarts!)
-- ============================================================================
CREATE TABLE channels.pacing_events (
  id            BIGSERIAL   PRIMARY KEY,
  tenant_id     UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  connection_id UUID        NOT NULL,
  item_id       UUID,
  action_kind   TEXT        NOT NULL CHECK (action_kind IN ('poshmark_delist','poshmark_share','tier2_action','api_call')),
  occurred_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES channels.connections(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE channels.pacing_events OWNER TO resale_migrator;
CREATE INDEX idx_pacing_conn_kind_time ON channels.pacing_events (tenant_id, connection_id, action_kind, occurred_at DESC);
CREATE INDEX idx_pacing_conn_item_kind ON channels.pacing_events (tenant_id, connection_id, item_id, action_kind, occurred_at DESC) WHERE item_id IS NOT NULL;
ALTER TABLE channels.pacing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.pacing_events FORCE ROW LEVEL SECURITY;

CREATE POLICY pacing_tenant_isolation ON channels.pacing_events
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT ON channels.pacing_events TO resale_app;
GRANT USAGE, SELECT ON SEQUENCE channels.pacing_events_id_seq TO resale_app;

-- ============================================================================
-- 5. Per-Channel Circuit Breaker Health
-- ============================================================================
CREATE TABLE channels.connection_health (
  connection_id        UUID        PRIMARY KEY,
  tenant_id            UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  circuit_state        TEXT        NOT NULL DEFAULT 'closed' CHECK (circuit_state IN ('closed','open','half_open')),
  consecutive_failures INTEGER     NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  open_until           TIMESTAMPTZ,
  last_error           TEXT,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (circuit_state <> 'open' OR open_until IS NOT NULL),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES channels.connections(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE channels.connection_health OWNER TO resale_migrator;
ALTER TABLE channels.connection_health ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.connection_health FORCE ROW LEVEL SECURITY;

CREATE POLICY health_tenant_isolation ON channels.connection_health
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON channels.connection_health TO resale_app;

-- ============================================================================
-- 6. Isolated Public Webhook Endpoints & Inbound Queue (webhook_ingestor role)
-- ============================================================================
CREATE TABLE channels.webhook_endpoints (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  connection_id       UUID        NOT NULL,
  channel             TEXT        NOT NULL REFERENCES core.channels(id),
  path_token          TEXT        NOT NULL UNIQUE CHECK (length(path_token) >= 24),
  verification_secret TEXT,
  is_active           BOOLEAN     NOT NULL DEFAULT true,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES channels.connections(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE channels.webhook_endpoints OWNER TO resale_migrator;
ALTER TABLE channels.webhook_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.webhook_endpoints FORCE ROW LEVEL SECURITY;

CREATE POLICY webhook_endpoints_app ON channels.webhook_endpoints
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

-- Narrow public-ingress SELECT policy: active endpoints only
CREATE POLICY webhook_endpoints_ingestor_select ON channels.webhook_endpoints
  FOR SELECT TO webhook_ingestor
  USING (is_active = true);

GRANT SELECT, INSERT, UPDATE ON channels.webhook_endpoints TO resale_app;
GRANT SELECT ON channels.webhook_endpoints TO webhook_ingestor;

CREATE TABLE channels.inbound_webhooks (
  id                BIGSERIAL   PRIMARY KEY,
  tenant_id         UUID        NOT NULL REFERENCES core.tenants(id) ON DELETE RESTRICT,
  connection_id     UUID        NOT NULL,
  channel           TEXT        NOT NULL REFERENCES core.channels(id),
  external_event_id TEXT        NOT NULL CHECK (length(trim(external_event_id)) > 0),
  event_topic       TEXT        NOT NULL,
  raw_payload       JSONB       NOT NULL,
  status            TEXT        NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processed','ignored','dead_letter')),
  received_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at      TIMESTAMPTZ,

  UNIQUE (tenant_id, channel, external_event_id),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES channels.connections(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE channels.inbound_webhooks OWNER TO resale_migrator;
CREATE INDEX idx_inbound_webhooks_queued ON channels.inbound_webhooks (id ASC) WHERE status = 'queued';
ALTER TABLE channels.inbound_webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.inbound_webhooks FORCE ROW LEVEL SECURITY;

CREATE POLICY inbound_webhooks_app ON channels.inbound_webhooks
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY inbound_webhooks_dispatcher_select ON channels.inbound_webhooks
  FOR SELECT TO resale_worker_dispatcher
  USING (true);

CREATE POLICY inbound_webhooks_ingestor_insert ON channels.inbound_webhooks
  FOR INSERT TO webhook_ingestor
  WITH CHECK (
    status = 'queued'
    AND processed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM channels.webhook_endpoints we
      WHERE we.tenant_id = inbound_webhooks.tenant_id
        AND we.connection_id = inbound_webhooks.connection_id
        AND we.channel = inbound_webhooks.channel
        AND we.is_active = true
    )
  );

GRANT SELECT, INSERT, UPDATE ON channels.inbound_webhooks TO resale_app;
GRANT USAGE, SELECT ON SEQUENCE channels.inbound_webhooks_id_seq TO resale_app;
GRANT SELECT ON channels.inbound_webhooks TO resale_worker_dispatcher;
-- Least-privilege webhook_ingestor: narrow column-scoped INSERT only + sequence USAGE (zero SELECT/UPDATE/DELETE!)
GRANT INSERT (tenant_id, connection_id, channel, external_event_id, event_topic, raw_payload)
  ON channels.inbound_webhooks TO webhook_ingestor;
GRANT USAGE ON SEQUENCE channels.inbound_webhooks_id_seq TO webhook_ingestor;

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION channels.fn_notify_inbound_webhook()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_notify('inbound_webhooks', NEW.id::text);
  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION channels.fn_notify_inbound_webhook() OWNER TO resale_migrator;

CREATE TRIGGER trg_inbound_webhooks_notify
  AFTER INSERT ON channels.inbound_webhooks
  FOR EACH ROW EXECUTE FUNCTION channels.fn_notify_inbound_webhook();

-- ============================================================================
-- 7. Idempotent Processed Orders (Supports 15-min Lookback Overlap Pollers)
-- ============================================================================
CREATE TABLE channels.processed_orders (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel           TEXT        NOT NULL REFERENCES core.channels(id),
  external_order_id TEXT        NOT NULL,
  item_id           UUID,
  processed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, channel, external_order_id)
);
ALTER TABLE channels.processed_orders OWNER TO resale_migrator;
ALTER TABLE channels.processed_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.processed_orders FORCE ROW LEVEL SECURITY;

CREATE POLICY processed_orders_tenant_isolation ON channels.processed_orders
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT ON channels.processed_orders TO resale_app;

-- +goose Down
DROP SCHEMA IF EXISTS channels CASCADE;
