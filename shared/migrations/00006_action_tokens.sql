-- +goose Up
-- Migration 00006: Replay-protection store for short-lived HMAC-signed ntfy quick-action tokens.

CREATE TABLE core.consumed_action_tokens (
  jti         UUID        PRIMARY KEY,
  tenant_id   UUID        NOT NULL REFERENCES core.tenants(id) ON DELETE RESTRICT,
  action_kind TEXT        NOT NULL CHECK (length(trim(action_kind)) > 0),
  resource_id UUID        NOT NULL,
  consumed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);
ALTER TABLE core.consumed_action_tokens OWNER TO resale_migrator;

CREATE INDEX idx_consumed_action_tokens_expires
  ON core.consumed_action_tokens (expires_at);

ALTER TABLE core.consumed_action_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.consumed_action_tokens FORCE ROW LEVEL SECURITY;

CREATE POLICY consumed_action_tokens_app_all ON core.consumed_action_tokens
  FOR ALL
  TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY consumed_action_tokens_dispatcher_prune_select ON core.consumed_action_tokens
  FOR SELECT
  TO resale_worker_dispatcher
  USING (expires_at < now());

CREATE POLICY consumed_action_tokens_dispatcher_prune_delete ON core.consumed_action_tokens
  FOR DELETE
  TO resale_worker_dispatcher
  USING (expires_at < now());

CREATE POLICY consumed_action_tokens_migrator_all ON core.consumed_action_tokens
  FOR ALL
  TO resale_migrator
  USING (true)
  WITH CHECK (true);

-- Zero grants to nocodb_tenant_group or webhook_ingestor.
GRANT SELECT, INSERT ON core.consumed_action_tokens TO resale_app;
GRANT SELECT, DELETE ON core.consumed_action_tokens TO resale_worker_dispatcher;

-- +goose Down
-- Forward-only migration (apps/migrate executes -- +goose Up only).
