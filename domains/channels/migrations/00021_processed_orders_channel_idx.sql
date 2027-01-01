-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of channels.processed_orders.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
processed_orders_channel_idx
ON channels.processed_orders (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
channels.processed_orders_channel_idx;
