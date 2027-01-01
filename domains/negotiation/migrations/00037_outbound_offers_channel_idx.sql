-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of negotiation.outbound_offers.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
outbound_offers_channel_idx
ON negotiation.outbound_offers (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
negotiation.outbound_offers_channel_idx;
