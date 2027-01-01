#!/usr/bin/env bash
set -euo pipefail

# Creates separate `resale` (domain schemas) and `nocodb_meta` (NocoDB UI metadata) databases
# plus the 5 least-privilege roles so NocoDB can never drift DDL or bypass FORCE RLS.
# Uses psql -v literal/identifier quoting so passwords with quotes or special chars are safe.
psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v postgres_db="$POSTGRES_DB" \
  -v resale_migrator_pw="$RESALE_MIGRATOR_PASSWORD" \
  -v resale_app_pw="$RESALE_APP_PASSWORD" \
  -v resale_dispatcher_pw="$RESALE_DISPATCHER_PASSWORD" \
  -v webhook_ingestor_pw="$WEBHOOK_INGESTOR_PASSWORD" \
  -v nocodb_meta_pw="$NOCODB_META_PASSWORD" \
  -v nocodb_tenant_default_pw="$NOCODB_TENANT_DEFAULT_PASSWORD" \
  <<-'EOSQL'
  CREATE EXTENSION IF NOT EXISTS citext;
  CREATE DATABASE nocodb_meta;

  CREATE ROLE resale_migrator LOGIN PASSWORD :'resale_migrator_pw';
  CREATE ROLE resale_app LOGIN PASSWORD :'resale_app_pw';
  CREATE ROLE resale_worker_dispatcher LOGIN PASSWORD :'resale_dispatcher_pw';
  CREATE ROLE webhook_ingestor LOGIN PASSWORD :'webhook_ingestor_pw';
  CREATE ROLE nocodb_tenant_group NOLOGIN;
  CREATE ROLE nocodb_meta_user LOGIN PASSWORD :'nocodb_meta_pw';

  -- Example default household tenant role for NocoDB Base connection
  CREATE ROLE nocodb_tenant_default LOGIN PASSWORD :'nocodb_tenant_default_pw' IN ROLE nocodb_tenant_group;

  GRANT ALL PRIVILEGES ON DATABASE :"postgres_db" TO resale_migrator;
  GRANT USAGE, CREATE ON SCHEMA public TO resale_migrator;
  GRANT CONNECT ON DATABASE :"postgres_db" TO resale_app, resale_worker_dispatcher, webhook_ingestor, nocodb_tenant_group;
  GRANT ALL PRIVILEGES ON DATABASE nocodb_meta TO nocodb_meta_user;

  -- Only the roles granted above may connect. PUBLIC otherwise reaches both databases.
  REVOKE CONNECT ON DATABASE :"postgres_db", nocodb_meta FROM PUBLIC;
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;

  -- Server-side limits for every login role. The migrator has none: it may wait on its advisory lock.
  ALTER ROLE resale_app SET lock_timeout = '10s';
  ALTER ROLE resale_app SET statement_timeout = '30s';
  ALTER ROLE resale_app SET idle_in_transaction_session_timeout = '60s';
  ALTER ROLE resale_worker_dispatcher SET lock_timeout = '10s';
  ALTER ROLE resale_worker_dispatcher SET statement_timeout = '30s';
  ALTER ROLE resale_worker_dispatcher SET idle_in_transaction_session_timeout = '60s';
  ALTER ROLE webhook_ingestor SET lock_timeout = '10s';
  ALTER ROLE webhook_ingestor SET statement_timeout = '30s';
  ALTER ROLE webhook_ingestor SET idle_in_transaction_session_timeout = '60s';
  ALTER ROLE nocodb_tenant_default SET lock_timeout = '10s';
  ALTER ROLE nocodb_tenant_default SET statement_timeout = '60s';
  ALTER ROLE nocodb_tenant_default SET idle_in_transaction_session_timeout = '60s';
EOSQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "nocodb_meta" <<-'EOSQL'
  ALTER SCHEMA public OWNER TO nocodb_meta_user;
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;
EOSQL
