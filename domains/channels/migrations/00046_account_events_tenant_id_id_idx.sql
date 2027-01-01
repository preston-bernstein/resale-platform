-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.account_events.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
account_events_tenant_id_id_idx
ON channels.account_events (tenant_id, id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.account_events_tenant_id_id_idx;
