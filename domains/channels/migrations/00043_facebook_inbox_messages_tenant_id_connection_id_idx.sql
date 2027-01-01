-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.facebook_inbox_messages.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
facebook_inbox_messages_tenant_id_connection_id_idx
ON channels.facebook_inbox_messages (tenant_id, connection_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.facebook_inbox_messages_tenant_id_connection_id_idx;
