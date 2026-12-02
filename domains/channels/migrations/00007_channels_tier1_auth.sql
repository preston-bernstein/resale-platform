-- +goose Up
-- Migration 00007: Tier-1 BYO OAuth app credentials and single-use PKCE state store
-- (both FORCE RLS and strictly resale_app ONLY; zero grants to NocoDB/dispatcher/webhook_ingestor).

CREATE TABLE channels.app_credentials (
  tenant_id         UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel           TEXT        NOT NULL REFERENCES core.channels(id),
  environment       TEXT        NOT NULL DEFAULT 'production' CHECK (environment IN ('sandbox','draft_only','production')),
  encrypted_payload BYTEA       NOT NULL,
  wrapped_dek       BYTEA       NOT NULL,
  key_version       INTEGER     NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, channel, environment)
);
ALTER TABLE channels.app_credentials OWNER TO resale_migrator;
ALTER TABLE channels.app_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.app_credentials FORCE ROW LEVEL SECURITY;

CREATE POLICY app_credentials_app_only ON channels.app_credentials
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON channels.app_credentials TO resale_app;

CREATE TRIGGER trg_app_credentials_updated_at
  BEFORE UPDATE ON channels.app_credentials
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

CREATE TABLE channels.oauth_states (
  state_hash     TEXT        PRIMARY KEY CHECK (length(state_hash) = 64),
  tenant_id      UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel        TEXT        NOT NULL REFERENCES core.channels(id),
  environment    TEXT        NOT NULL DEFAULT 'production' CHECK (environment IN ('sandbox','draft_only','production')),
  callback_url   TEXT        NOT NULL,
  encrypted_pkce BYTEA       NOT NULL,
  wrapped_dek    BYTEA       NOT NULL,
  key_version    INTEGER     NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  expires_at     TIMESTAMPTZ NOT NULL,
  consumed_at    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE channels.oauth_states OWNER TO resale_migrator;
CREATE INDEX idx_oauth_states_expires
  ON channels.oauth_states (expires_at)
  WHERE consumed_at IS NULL;
ALTER TABLE channels.oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.oauth_states FORCE ROW LEVEL SECURITY;

CREATE POLICY oauth_states_app_only ON channels.oauth_states
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON channels.oauth_states TO resale_app;

-- +goose Down
-- Forward-only migration (apps/migrate executes -- +goose Up only).
