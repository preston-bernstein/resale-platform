-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of negotiation.reservations.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
reservations_channel_idx
ON negotiation.reservations (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
negotiation.reservations_channel_idx;
