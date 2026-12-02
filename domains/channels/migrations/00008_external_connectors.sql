-- +goose Up
-- Migration 00008: Tenant-configured outbound signed webhook connectors for custom channel bridges.
-- Strictly FORCE RLS and resale_app ONLY; zero grants to NocoDB/dispatcher/webhook_ingestor.

CREATE TABLE channels.external_connectors (
  tenant_id        UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel          TEXT        NOT NULL REFERENCES core.channels(id),
  endpoint_url     TEXT        NOT NULL CHECK (endpoint_url ~ '^https?://'),
  encrypted_secret BYTEA       NOT NULL,
  wrapped_dek      BYTEA       NOT NULL,
  key_version      INTEGER     NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  timeout_ms       INTEGER     NOT NULL DEFAULT 15000 CHECK (timeout_ms >= 1000 AND timeout_ms <= 60000),
  is_enabled       BOOLEAN     NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, channel)
);
ALTER TABLE channels.external_connectors OWNER TO resale_migrator;
ALTER TABLE channels.external_connectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels.external_connectors FORCE ROW LEVEL SECURITY;

CREATE POLICY external_connectors_app_only ON channels.external_connectors
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON channels.external_connectors TO resale_app;

CREATE TRIGGER trg_external_connectors_updated_at
  BEFORE UPDATE ON channels.external_connectors
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- +goose Down
-- Forward-only migration (apps/migrate executes -- +goose Up only).
