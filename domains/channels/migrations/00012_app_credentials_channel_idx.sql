-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.app_credentials.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
app_credentials_channel_idx
ON channels.app_credentials (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.app_credentials_channel_idx;
