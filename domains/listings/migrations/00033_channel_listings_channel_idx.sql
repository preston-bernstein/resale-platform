-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of listings.channel_listings.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
channel_listings_channel_idx
ON listings.channel_listings (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
listings.channel_listings_channel_idx;
