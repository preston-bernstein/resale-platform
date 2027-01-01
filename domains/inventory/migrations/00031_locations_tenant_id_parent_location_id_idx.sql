-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of inventory.locations.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
locations_tenant_id_parent_location_id_idx
ON inventory.locations (tenant_id, parent_location_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
inventory.locations_tenant_id_parent_location_id_idx;
