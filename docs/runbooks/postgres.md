# PostgreSQL access limits for existing databases

`docker/postgres-init/01-init-dbs.sh` runs only when the data volume is empty. A database made before
these limits existed keeps its old access. Apply them one time, by hand.

## Apply the limits

1. Take a backup: `docker compose exec postgres-backup /backup.sh`.
2. Open a superuser shell: `docker compose exec postgres psql -U postgres -d resale`.
3. Run the statements below.

The statements grant access by name before they take the default access away. Keep that order:
revoking first locks the services out.

```sql
BEGIN;
GRANT CONNECT ON DATABASE resale TO resale_migrator, resale_app, resale_worker_dispatcher, webhook_ingestor, nocodb_tenant_group;
GRANT CONNECT ON DATABASE nocodb_meta TO nocodb_meta_user;
REVOKE CONNECT ON DATABASE resale, nocodb_meta FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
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
COMMIT;
\connect nocodb_meta
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
```

## On the Kubernetes deployment

Open the superuser shell with `kubectl exec -it -n resale resale-db-1 -c postgres -- psql -d resale`.
Restart with `kubectl rollout restart deployment -n resale`.

## Check the result

1. Restart the services: `docker compose restart worker webhook-ingress nocodb`.
2. Confirm that they report healthy: `docker compose ps`.

A role that you added by hand needs its own `GRANT CONNECT ON DATABASE resale TO <role>;`.
Members of `nocodb_tenant_group` already have it.

## Undo

```sql
GRANT CONNECT ON DATABASE resale, nocodb_meta TO PUBLIC;
ALTER ROLE resale_app RESET ALL;
ALTER ROLE resale_worker_dispatcher RESET ALL;
ALTER ROLE webhook_ingestor RESET ALL;
ALTER ROLE nocodb_tenant_default RESET ALL;
```
