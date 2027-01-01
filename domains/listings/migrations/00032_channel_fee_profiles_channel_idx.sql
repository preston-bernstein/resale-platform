-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of listings.channel_fee_profiles.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
channel_fee_profiles_channel_idx
ON listings.channel_fee_profiles (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
listings.channel_fee_profiles_channel_idx;
