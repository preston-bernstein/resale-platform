-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of listings.sale_conflicts.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
sale_conflicts_conflicting_channel_idx
ON listings.sale_conflicts (conflicting_channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
listings.sale_conflicts_conflicting_channel_idx;
