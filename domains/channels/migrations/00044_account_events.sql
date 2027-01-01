-- +goose Up
-- Every account step per marketplace, append only, so the application
-- role can add and read events but never change or remove one.

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS channels.account_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id UUID NOT NULL DEFAULT core.effective_tenant_id()
    REFERENCES core.tenants (id) ON DELETE RESTRICT,
    channel TEXT NOT NULL REFERENCES core.channels (id),
    flow_id UUID,
    account_action TEXT NOT NULL,
    state TEXT NOT NULL CHECK (
        state IN ('running', 'needs_user', 'succeeded', 'failed')
    ),
    code TEXT,
    message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- The runner wraps the file in a transaction; squawk sees one statement.
-- squawk-ignore prefer-robust-stmts
ALTER TABLE channels.account_events OWNER TO resale_migrator;
-- squawk-ignore prefer-robust-stmts
ALTER TABLE channels.account_events ENABLE ROW LEVEL SECURITY;
-- squawk-ignore prefer-robust-stmts
ALTER TABLE channels.account_events FORCE ROW LEVEL SECURITY;

CREATE POLICY account_events_tenant_isolation ON channels.account_events
FOR ALL TO resale_app
USING (tenant_id = core.effective_tenant_id())
WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT ON channels.account_events TO resale_app;

-- +goose Down
-- Forward-only migration (apps/migrate executes -- +goose Up only).
