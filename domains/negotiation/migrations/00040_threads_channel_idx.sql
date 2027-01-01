-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of negotiation.threads.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
threads_channel_idx
ON negotiation.threads (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
negotiation.threads_channel_idx;
