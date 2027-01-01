-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of inventory.items.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
items_sale_platform_idx
ON inventory.items (sale_platform);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
inventory.items_sale_platform_idx;
