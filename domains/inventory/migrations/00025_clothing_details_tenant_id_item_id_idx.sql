-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of inventory.clothing_details.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
clothing_details_tenant_id_item_id_idx
ON inventory.clothing_details (tenant_id, item_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
inventory.clothing_details_tenant_id_item_id_idx;
