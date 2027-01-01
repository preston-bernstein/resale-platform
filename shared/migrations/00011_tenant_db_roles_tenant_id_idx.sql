-- +goose NO TRANSACTION
-- +goose Up
-- The index for a foreign key of core.tenant_db_roles.
SET lock_timeout = '5s';
SET statement_timeout = '60s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS
tenant_db_roles_tenant_id_idx
ON core.tenant_db_roles (tenant_id);

-- +goose Down
SET lock_timeout = '5s';
SET statement_timeout = '60s';
DROP INDEX CONCURRENTLY IF EXISTS
core.tenant_db_roles_tenant_id_idx;
