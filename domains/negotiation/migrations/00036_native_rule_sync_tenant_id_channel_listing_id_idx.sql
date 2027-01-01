-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of negotiation.native_rule_sync.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
native_rule_sync_tenant_id_channel_listing_id_idx
ON negotiation.native_rule_sync (tenant_id, channel_listing_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
negotiation.native_rule_sync_tenant_id_channel_listing_id_idx;
