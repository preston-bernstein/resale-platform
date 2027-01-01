#!/usr/bin/env bats

setup() {
  SCRIPT="$BATS_TEST_DIRNAME/../../docker/postgres-init/01-init-dbs.sh"
  LOG="$BATS_TEST_TMPDIR/psql.log"
  mkdir "$BATS_TEST_TMPDIR/bin"
  cat >"$BATS_TEST_TMPDIR/bin/psql" <<'FAKE'
#!/usr/bin/env bash
printf 'call\n' >>"$LOG"
printf 'arg %s\n' "$@" >>"$LOG"
cat >>"$LOG"
exit "${PSQL_STATUS:-0}"
FAKE
  chmod +x "$BATS_TEST_TMPDIR/bin/psql"
  export LOG PATH="$BATS_TEST_TMPDIR/bin:$PATH"
  export POSTGRES_USER=postgres POSTGRES_DB=resale
  export RESALE_MIGRATOR_PASSWORD=pw-migrator RESALE_APP_PASSWORD="pw-a'pp"
  export RESALE_DISPATCHER_PASSWORD=pw-dispatcher WEBHOOK_INGESTOR_PASSWORD=pw-ingestor
  export NOCODB_META_PASSWORD=pw-meta NOCODB_TENANT_DEFAULT_PASSWORD=pw-tenant
}

@test "passes each password as a psql variable and never inside the SQL" {
  run bash "$SCRIPT"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  run grep -F "pw-a'pp" "$LOG"
  [ "$status" -eq 0 ]
  [ "$output" = "arg resale_app_pw=pw-a'pp" ]
  run grep -F "PASSWORD :'resale_app_pw'" "$LOG"
  [ "$status" -eq 0 ]
}

@test "removes the default access of PUBLIC and limits the service roles" {
  run bash "$SCRIPT"
  [ "$status" -eq 0 ]
  run grep -F 'REVOKE CONNECT ON DATABASE :"postgres_db", nocodb_meta FROM PUBLIC;' "$LOG"
  [ "$status" -eq 0 ]
  run grep -c -E 'ALTER ROLE (resale_app|resale_worker_dispatcher|webhook_ingestor) SET (lock|statement)_timeout' "$LOG"
  [ "$output" -eq 6 ]
  run grep -c '^call$' "$LOG"
  [ "$output" -eq 2 ]
}

@test "stops when a password is not set" {
  unset WEBHOOK_INGESTOR_PASSWORD
  run bash "$SCRIPT"
  [ "$status" -ne 0 ]
  [[ "$output" == *"WEBHOOK_INGESTOR_PASSWORD"* ]]
  [ ! -e "$LOG" ]
}

@test "a failed statement stops the script before the second database" {
  run env PSQL_STATUS=3 bash "$SCRIPT"
  [ "$status" -eq 3 ]
  run grep -c '^call$' "$LOG"
  [ "$output" -eq 1 ]
  run grep -F 'arg ON_ERROR_STOP=1' "$LOG"
  [ "$status" -eq 0 ]
}

@test "gives every login role its timeouts, except the migrator" {
  run bash "$SCRIPT"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  for role in resale_app resale_worker_dispatcher webhook_ingestor nocodb_tenant_default; do
    for setting in lock_timeout statement_timeout idle_in_transaction_session_timeout; do
      run grep -c -F "ALTER ROLE $role SET $setting = " "$LOG"
      [ "$status" -eq 0 ]
      [ "$output" -eq 1 ]
    done
  done
}
