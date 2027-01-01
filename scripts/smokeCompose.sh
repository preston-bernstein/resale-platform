#!/usr/bin/env bash
set -euo pipefail

# Live end-to-end smoke test against real PostgreSQL 17 + Docker Compose stack.
# Safe to run locally or in CI: uses an isolated project name and cleans up all temporary state.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

main() {
  for tool in docker openssl curl; do
    command -v "$tool" >/dev/null 2>&1 || {
      echo "ERROR: $tool is required." >&2
      exit 127
    }
  done

  if ! docker info >/dev/null 2>&1; then
    echo "ERROR: Docker daemon is not running. Start Docker Desktop / Docker Engine and retry." >&2
    exit 1
  fi

  PROJECT_NAME="resale-smoke-$$"
  BACKUP_DIR=""
  ENV_FILE="$(mktemp "${TMPDIR:-/tmp}/resale-smoke-env.XXXXXX")"
  CREATED_SECRET=0
  CREATED_SECRETS_DIR=0

  cleanup() {
    local exit_code=$?
    docker compose -p "$PROJECT_NAME" --profile local-ntfy --env-file "$ENV_FILE" down -v --remove-orphans >/dev/null 2>&1 || true
    rm -f "$ENV_FILE"
    rm -rf "$BACKUP_DIR"
    if [[ "$CREATED_SECRET" -eq 1 ]]; then
      rm -f "$REPO_ROOT/secrets/master_key.hex"
    fi
    if [[ "$CREATED_SECRETS_DIR" -eq 1 ]]; then
      rmdir "$REPO_ROOT/secrets" 2>/dev/null || true
    fi
    exit "$exit_code"
  }
  trap cleanup EXIT

  gen_pw() { openssl rand -hex 12; }
  OPERATOR_SECRET="$(gen_pw)"

  # The backup service writes as this user into a throwaway folder, not into ./backups.
  BACKUP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/resale-smoke-backups.XXXXXX")"

  cat >"$ENV_FILE" <<EOF
BACKUP_UID=$(id -u)
BACKUP_GID=$(id -g)
BACKUP_HOST_DIR=$BACKUP_DIR
POSTGRES_SUPERUSER_PASSWORD=$(gen_pw)
RESALE_MIGRATOR_PASSWORD=$(gen_pw)
RESALE_APP_PASSWORD=$(gen_pw)
RESALE_DISPATCHER_PASSWORD=$(gen_pw)
WEBHOOK_INGESTOR_PASSWORD=$(gen_pw)
NOCODB_META_PASSWORD=$(gen_pw)
NOCODB_TENANT_DEFAULT_PASSWORD=$(gen_pw)
NOCODB_JWT_SECRET=$(gen_pw)
NTFY_TOPIC=resale-smoke-alerts
OPERATOR_API_SECRET=$OPERATOR_SECRET
NTFY_ACTION_SECRET=$(openssl rand -hex 24)
EOF

  if [[ ! -f "$REPO_ROOT/secrets/master_key.hex" ]]; then
    if [[ ! -d "$REPO_ROOT/secrets" ]]; then
      mkdir -p "$REPO_ROOT/secrets"
      CREATED_SECRETS_DIR=1
    fi
    openssl rand -hex 32 >"$REPO_ROOT/secrets/master_key.hex"
    # the worker runs as UID 1000 and /readyz now reports 503 when the key is unreadable;
    # this throwaway smoke key must be world-readable so the CI runner's UID does not lock it out.
    chmod 644 "$REPO_ROOT/secrets/master_key.hex"
    CREATED_SECRET=1
  fi

  echo "==> Booting PostgreSQL 17, migrations, local-ntfy, worker, web, and webhook-ingress..."
  docker compose -p "$PROJECT_NAME" --profile local-ntfy --env-file "$ENV_FILE" up -d --build postgres migrate ntfy worker web webhook-ingress || {
    docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" logs --tail=50 worker >&2
    exit 1
  }

  wait_http() {
    local url="$1"
    local label="$2"
    for _ in $(seq 1 40); do
      if curl -fsS "$url" >/dev/null 2>&1; then
        echo "  [OK] $label ($url)"
        return 0
      fi
      sleep 1
    done
    echo "  [FAIL] $label ($url) did not become ready in time" >&2
    docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" logs --tail=50 >&2
    return 1
  }

  wait_http "http://127.0.0.1:8081/healthz" "worker /healthz"
  wait_http "http://127.0.0.1:8081/readyz" "worker /readyz (real Postgres 17 + resale_app)"
  wait_http "http://127.0.0.1:8081/openapi.json" "worker /openapi.json"
  wait_http "http://127.0.0.1:8081/metrics" "worker /metrics"
  wait_http "http://127.0.0.1:8082/healthz" "webhook-ingress /healthz"
  wait_http "http://127.0.0.1:8082/readyz" "webhook-ingress /readyz (real Postgres 17 + webhook_ingestor)"
  wait_http "http://127.0.0.1:8083/healthz" "web PWA /healthz"
  wait_http "http://127.0.0.1:8083/" "web PWA SPA index"
  wait_http "http://127.0.0.1:8090/v1/health" "ntfy /v1/health"

  echo "==> Waiting for the NocoDB and backup healthchecks..."
  docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" up -d --wait --wait-timeout 240 nocodb postgres-backup || {
    for service in nocodb postgres-backup; do
      container="$(docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" ps -aq "$service")"
      docker inspect --format '{{json .State}}' "$container" >&2
    done
    docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" logs --tail=40 nocodb postgres-backup >&2
    exit 1
  }
  echo "  [OK] nocodb and postgres-backup report healthy"

  echo "==> Verifying worker -> ntfy live push notification delivery..."
  PUSH_REPLY="$(curl -fsS -X POST "http://127.0.0.1:8081/api/notifications/test" \
    -H "X-Internal-Proxy-Secret: $OPERATOR_SECRET" \
    -H "X-Tenant-Id: 00000000-0000-4000-8000-000000000000")"
  grep -q '"sent":true' <<<"$PUSH_REPLY"
  echo "  [OK] POST /api/notifications/test delivered to live ntfy"

  echo "==> Verifying PostgreSQL 17 domain schemas and FORCE RLS invariants..."
  SCHEMA_COUNT="$(docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" exec -T postgres \
    psql -U postgres -d resale -tAc \
    "SELECT count(*) FROM information_schema.schemata WHERE schema_name IN ('core','inventory','listings','negotiation','channels');")"
  if [[ "$SCHEMA_COUNT" -ne 5 ]]; then
    echo "  [FAIL] Expected 5 domain schemas, found $SCHEMA_COUNT" >&2
    exit 1
  fi

  UNFORCED_RLS="$(docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" exec -T postgres \
    psql -U postgres -d resale -tAc \
    "SELECT count(*) FROM pg_tables t JOIN pg_namespace n ON n.nspname = t.schemaname JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = t.tablename WHERE t.schemaname IN ('inventory','listings','negotiation','channels') AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity);")"
  if [[ "$UNFORCED_RLS" -ne 0 ]]; then
    echo "  [FAIL] Found $UNFORCED_RLS tables without ENABLE+FORCE RLS" >&2
    exit 1
  fi

  echo "==> Smoke test PASSED: all 5 schemas, FORCE RLS, migrations, worker, and webhook-ingress verified on real PostgreSQL 17!"
}

main "$@"
