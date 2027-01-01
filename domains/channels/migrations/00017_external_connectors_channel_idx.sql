-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.external_connectors.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
external_connectors_channel_idx
ON channels.external_connectors (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.external_connectors_channel_idx;
