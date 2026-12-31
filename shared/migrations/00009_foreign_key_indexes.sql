-- +goose Up
-- Migration 00009: indexes for the foreign keys of the tables that grow.
--
-- Skipped on purpose:
--   * item detail tables, key (tenant_id, item_id): the primary key on
--     item_id already serves the lookup.
--   * native_rule_sync, connection_health, credentials: the primary key is
--     the second column of the key.
--   * keys to core.channels: a short fixed list that is never deleted from.
--   * keys to core.tenants alone: one seller per tenant row, and tenants are
--     not deleted in normal use.
--   * locations.parent_location_id and automation_consents: both tables stay
--     small.
--
-- The runner wraps each file in a transaction, so CONCURRENTLY is not
-- possible here. The tables are small on one host, so the short write lock is
-- acceptable.

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS items_tenant_id_location_id_idx
ON inventory.items (tenant_id, location_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS clothing_details_tenant_id_brand_id_idx
ON inventory.clothing_details (tenant_id, brand_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS clothing_details_tenant_id_color_id_idx
ON inventory.clothing_details (tenant_id, color_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS clothing_details_tenant_id_department_id_idx
ON inventory.clothing_details (tenant_id, department_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS clothing_details_tenant_id_material_id_idx
ON inventory.clothing_details (tenant_id, material_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS phone_pairing_tokens_tenant_id_item_id_idx
ON inventory.phone_pairing_tokens (tenant_id, item_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS inbound_webhooks_tenant_id_connection_id_idx
ON channels.inbound_webhooks (tenant_id, connection_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS manual_tasks_tenant_id_channel_listing_id_idx
ON listings.manual_tasks (tenant_id, channel_listing_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS sale_conflicts_tenant_id_item_id_idx
ON listings.sale_conflicts (tenant_id, item_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS sync_jobs_tenant_id_channel_listing_id_idx
ON listings.sync_jobs (tenant_id, channel_listing_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS policies_tenant_id_item_id_idx
ON negotiation.policies (tenant_id, item_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS reservations_tenant_id_item_id_idx
ON negotiation.reservations (tenant_id, item_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS reservations_tenant_id_thread_id_idx
ON negotiation.reservations (tenant_id, thread_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS threads_tenant_id_channel_listing_id_idx
ON negotiation.threads (tenant_id, channel_listing_id);

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS negotiation.threads_tenant_id_channel_listing_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS negotiation.reservations_tenant_id_thread_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS negotiation.reservations_tenant_id_item_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS negotiation.policies_tenant_id_item_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS listings.sync_jobs_tenant_id_channel_listing_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS listings.sale_conflicts_tenant_id_item_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS listings.manual_tasks_tenant_id_channel_listing_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS channels.inbound_webhooks_tenant_id_connection_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS inventory.phone_pairing_tokens_tenant_id_item_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS inventory.clothing_details_tenant_id_material_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS inventory.clothing_details_tenant_id_department_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS inventory.clothing_details_tenant_id_color_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS inventory.clothing_details_tenant_id_brand_id_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS inventory.items_tenant_id_location_id_idx;
