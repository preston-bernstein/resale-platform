-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.connection_health.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
connection_health_tenant_id_connection_id_idx
ON channels.connection_health (tenant_id, connection_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.connection_health_tenant_id_connection_id_idx;
