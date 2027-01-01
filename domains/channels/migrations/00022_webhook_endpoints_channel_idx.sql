-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.webhook_endpoints.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
webhook_endpoints_channel_idx
ON channels.webhook_endpoints (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.webhook_endpoints_channel_idx;
