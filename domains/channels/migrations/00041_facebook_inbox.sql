-- +goose Up
-- Migration 00041: Facebook inbox rows for guarded buyer replies.
-- FORCE RLS, resale_app write access, read-only NocoDB visibility.

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS channels.facebook_inbox_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT core.effective_tenant_id()
    REFERENCES core.tenants (id) ON DELETE RESTRICT,
    connection_id UUID NOT NULL,
    channel TEXT NOT NULL REFERENCES core.channels (id),
    external_thread_id TEXT NOT NULL CHECK (
        length(trim(external_thread_id)) > 0
    ),
    external_message_id TEXT NOT NULL CHECK (
        length(trim(external_message_id)) > 0
    ),
    external_listing_id TEXT,
    buyer_handle TEXT NOT NULL DEFAULT 'Facebook buyer',
    body TEXT NOT NULL,
    direction TEXT NOT NULL DEFAULT 'inbound' CHECK (
        direction IN ('inbound', 'outbound')
    ),
    thread_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'replied', 'needs_review', 'ignored')),
    reply_body TEXT,
    policy_action TEXT,
    -- squawk-ignore prefer-bigint-over-int
    offered_cents INTEGER CHECK (offered_cents IS NULL OR offered_cents >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (tenant_id, channel, external_message_id),
    FOREIGN KEY (tenant_id, connection_id)
    REFERENCES channels.connections (tenant_id, id) ON DELETE RESTRICT
);
-- The runner wraps the file in a transaction; squawk sees one statement.
-- squawk-ignore prefer-robust-stmts
ALTER TABLE channels.facebook_inbox_messages OWNER TO resale_migrator;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS idx_fb_inbox_pending
ON channels.facebook_inbox_messages (tenant_id, channel, created_at ASC)
WHERE status = 'pending';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS idx_fb_inbox_thread
ON channels.facebook_inbox_messages (
    tenant_id, channel, external_thread_id, created_at ASC
);
-- squawk-ignore prefer-robust-stmts
ALTER TABLE channels.facebook_inbox_messages ENABLE ROW LEVEL SECURITY;
-- squawk-ignore prefer-robust-stmts
ALTER TABLE channels.facebook_inbox_messages FORCE ROW LEVEL SECURITY;

CREATE POLICY fb_inbox_app
ON channels.facebook_inbox_messages
FOR ALL TO resale_app
USING (tenant_id = core.effective_tenant_id())
WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY fb_inbox_nocodb_select
ON channels.facebook_inbox_messages
FOR SELECT TO nocodb_tenant_group
USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE
ON channels.facebook_inbox_messages TO resale_app;
GRANT SELECT ON channels.facebook_inbox_messages TO nocodb_tenant_group;

CREATE TRIGGER trg_fb_inbox_updated_at
BEFORE UPDATE ON channels.facebook_inbox_messages
FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- +goose Down
-- Forward-only migration (apps/migrate executes -- +goose Up only).
