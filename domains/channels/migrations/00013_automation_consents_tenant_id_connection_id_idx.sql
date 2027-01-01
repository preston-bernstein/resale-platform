-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.automation_consents.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
automation_consents_tenant_id_connection_id_idx
ON channels.automation_consents (tenant_id, connection_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.automation_consents_tenant_id_connection_id_idx;
