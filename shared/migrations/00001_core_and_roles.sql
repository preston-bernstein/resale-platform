-- +goose Up
-- Migration 00001: Core shared multi-tenant primitives, canonical channels, and least-privilege roles.

CREATE EXTENSION IF NOT EXISTS citext;

-- +goose StatementBegin
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'resale_migrator') THEN
    CREATE ROLE resale_migrator NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'resale_app') THEN
    CREATE ROLE resale_app NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'resale_worker_dispatcher') THEN
    CREATE ROLE resale_worker_dispatcher NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'webhook_ingestor') THEN
    CREATE ROLE webhook_ingestor NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nocodb_tenant_group') THEN
    CREATE ROLE nocodb_tenant_group NOLOGIN;
  END IF;
END
$$;
-- +goose StatementEnd

CREATE SCHEMA IF NOT EXISTS core AUTHORIZATION resale_migrator;

GRANT USAGE ON SCHEMA core TO resale_app, resale_worker_dispatcher, webhook_ingestor, nocodb_tenant_group;

-- 1. Shared tenant identity (auth stays decoupled at reverse-proxy / Authentik / auth adapter).
CREATE TABLE core.tenants (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         TEXT        NOT NULL UNIQUE
                           CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{0,62}$'),
  email        CITEXT      NOT NULL UNIQUE,
  display_name TEXT        NOT NULL CHECK (length(trim(display_name)) > 0),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE core.tenants OWNER TO resale_migrator;

-- Deterministic default tenant compatible with resale-inventory SQLite migration.
INSERT INTO core.tenants (id, slug, email, display_name)
VALUES (
  '00000000-0000-4000-8000-000000000000',
  'default',
  'default@local.invalid',
  'Default Seller'
)
ON CONFLICT (id) DO NOTHING;

-- 2. Immutable mapping from static DB operator roles (e.g., nocodb_tenant_preston) to tenant_id.
-- Protected by FORCE RLS on `db_role = current_user` so tenants cannot enumerate other tenants' roles.
CREATE TABLE core.tenant_db_roles (
  db_role    TEXT        PRIMARY KEY CHECK (db_role ~ '^[a-z_][a-z0-9_]{0,62}$'),
  tenant_id  UUID        NOT NULL REFERENCES core.tenants(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE core.tenant_db_roles OWNER TO resale_migrator;
ALTER TABLE core.tenant_db_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.tenant_db_roles FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_db_roles_self_select ON core.tenant_db_roles
  FOR SELECT
  TO resale_app, nocodb_tenant_group
  USING (db_role = current_user);

CREATE POLICY tenant_db_roles_migrator_all ON core.tenant_db_roles
  FOR ALL
  TO resale_migrator
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON core.tenant_db_roles TO resale_app, nocodb_tenant_group;

-- Register default homelab NocoDB tenant role out of the box (matches docker/postgres-init/01-init-dbs.sh).
INSERT INTO core.tenant_db_roles (db_role, tenant_id)
VALUES ('nocodb_tenant_default', '00000000-0000-4000-8000-000000000000')
ON CONFLICT (db_role) DO NOTHING;

-- 3. Unforgeable tenant resolver:
--    - If current_user is registered in core.tenant_db_roles (NocoDB role), returns that tenant_id
--      unconditionally (ignoring any `SET app.current_tenant_id` override attempt).
--    - If current_user is a member of nocodb_tenant_group but unregistered, FAILS CLOSED (NULL).
--    - Otherwise (pooled resale_app role), reads transaction-local `app.current_tenant_id`.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION core.effective_tenant_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, core
AS $$
DECLARE
  v_role_tenant UUID;
  v_guc         TEXT;
BEGIN
  SELECT r.tenant_id INTO v_role_tenant
  FROM core.tenant_db_roles r
  WHERE r.db_role = current_user;

  IF v_role_tenant IS NOT NULL THEN
    RETURN v_role_tenant;
  END IF;

  -- Fail closed: unregistered NocoDB roles may never fall through to spoofable session GUCs
  IF pg_has_role(current_user, 'nocodb_tenant_group', 'MEMBER') THEN
    RETURN NULL;
  END IF;

  v_guc := NULLIF(current_setting('app.current_tenant_id', true), '');
  IF v_guc IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN v_guc::uuid;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION core.effective_tenant_id() OWNER TO resale_migrator;
GRANT EXECUTE ON FUNCTION core.effective_tenant_id() TO resale_app, nocodb_tenant_group;

-- Enforce tenant isolation on core.tenants too.
ALTER TABLE core.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.tenants FORCE ROW LEVEL SECURITY;

CREATE POLICY tenants_self_select ON core.tenants
  FOR SELECT
  TO resale_app, nocodb_tenant_group
  USING (id = core.effective_tenant_id());

CREATE POLICY tenants_migrator_all ON core.tenants
  FOR ALL
  TO resale_migrator
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON core.tenants TO resale_app, nocodb_tenant_group;

-- 4. Canonical channel registry (prevents free-text typos like "eBay" vs "ebay").
CREATE TABLE core.channels (
  id             TEXT    PRIMARY KEY CHECK (id ~ '^[a-z0-9_]+$'),
  display_name   TEXT    NOT NULL,
  tier           INTEGER NOT NULL CHECK (tier IN (1, 2)),
  default_mode   TEXT    NOT NULL CHECK (default_mode IN ('api','assisted','automated')),
  binding_mode   TEXT    NOT NULL CHECK (binding_mode IN ('binding_instant','binding_payment_pending','non_binding')),
  is_marketplace BOOLEAN NOT NULL DEFAULT true
);
ALTER TABLE core.channels OWNER TO resale_migrator;

INSERT INTO core.channels (id, display_name, tier, default_mode, binding_mode, is_marketplace) VALUES
  ('ebay',           'eBay',                 1, 'api',      'binding_payment_pending', true),
  ('reverb',         'Reverb',               1, 'api',      'binding_payment_pending', true),
  ('discogs',        'Discogs',              1, 'api',      'binding_payment_pending', true),
  ('etsy',           'Etsy',                 1, 'api',      'binding_payment_pending', true),
  ('poshmark',       'Poshmark',             2, 'assisted', 'binding_instant',         true),
  ('mercari',        'Mercari',              2, 'assisted', 'binding_instant',         true),
  ('depop',          'Depop',                2, 'assisted', 'non_binding',             true),
  ('grailed',        'Grailed',              2, 'assisted', 'binding_instant',         true),
  ('swappa',         'Swappa',               2, 'assisted', 'binding_payment_pending', true),
  ('vinted',         'Vinted',               2, 'assisted', 'binding_instant',         true),
  ('fb_marketplace', 'Facebook Marketplace', 2, 'assisted', 'non_binding',             true),
  ('offerup',        'OfferUp',              2, 'assisted', 'non_binding',             true),
  ('craigslist',     'Craigslist',           2, 'assisted', 'non_binding',             true),
  ('local_cash',     'Local Cash',           2, 'assisted', 'non_binding',             false),
  ('other',          'Other',                2, 'assisted', 'non_binding',             false)
ON CONFLICT (id) DO NOTHING;

GRANT SELECT ON core.channels TO resale_app, resale_worker_dispatcher, webhook_ingestor, nocodb_tenant_group;

-- 5. Cross-domain consumer cursors (keeps inventory.* read-only to downstream domains).
CREATE TABLE core.event_cursors (
  consumer_name TEXT        PRIMARY KEY CHECK (consumer_name ~ '^[a-z0-9_:-]+$'),
  last_event_id BIGINT      NOT NULL DEFAULT 0 CHECK (last_event_id >= 0),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE core.event_cursors OWNER TO resale_migrator;

GRANT SELECT, INSERT, UPDATE ON core.event_cursors TO resale_app, resale_worker_dispatcher;

-- Shared updated_at trigger helper.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION core.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION core.set_updated_at() OWNER TO resale_migrator;

-- Shared immutability trigger helper for append-only audit tables.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION core.prevent_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is append-only and immutable (% rejected)', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION core.prevent_mutation() OWNER TO resale_migrator;

-- +goose Down
DROP SCHEMA IF EXISTS core CASCADE;
