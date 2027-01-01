-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.oauth_states.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
oauth_states_tenant_id_idx
ON channels.oauth_states (tenant_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.oauth_states_tenant_id_idx;
