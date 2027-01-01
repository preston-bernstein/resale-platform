-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of negotiation.policies.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
policies_channel_idx
ON negotiation.policies (channel);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
negotiation.policies_channel_idx;
