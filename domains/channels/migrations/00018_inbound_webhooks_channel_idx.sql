-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.inbound_webhooks.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
inbound_webhooks_channel_idx
ON channels.inbound_webhooks (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.inbound_webhooks_channel_idx;
