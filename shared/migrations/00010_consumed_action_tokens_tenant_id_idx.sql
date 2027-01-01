-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of core.consumed_action_tokens.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
consumed_action_tokens_tenant_id_idx
ON core.consumed_action_tokens (tenant_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
core.consumed_action_tokens_tenant_id_idx;
