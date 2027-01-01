# Observability — Structured Logging, Metrics & Tracing

Resale Platform emits **vendor-neutral stdout JSON logs**, **Prometheus `/metrics`**, and **W3C `traceparent` + `x-request-id` correlation headers** so it plugs straight into Grafana Alloy + Loki + Prometheus, Datadog, Vector, Fluent Bit, CloudWatch, or OpenTelemetry with zero vendor lock-in.

## Canonical JSON Log Contract

Every log line written to `stdout` is a single JSON object (schema version `1`):

| Field | Type | Purpose |
| :--- | :--- | :--- |
| `schema_version` | integer | Always `1` (bumped only on breaking shape changes) |
| `ts` | string | UTC ISO-8601 timestamp (`2026-12-01T16:00:00.000Z`) |
| `level` | string | `debug`, `info`, `warn`, `error`, or `critical` |
| `service` | string | Service name (`resale-worker`, `webhook-ingress`, `migrate`) |
| `event` | string | Stable dot-separated event name for dashboards and alerts (for example, `http.request.completed`, `worker.tick.completed`, `webhook.accepted`, `webhook.rejected`, `operator.reservation.created`, `migration.completed`) |
| `msg` | string | Human-readable summary (never alert on free text) |
| `request_id` | string | Optional HTTP correlation ID (`x-request-id` header) |
| `run_id` | string | Process, background tick, or command-line run ID (the `RUN_ID` environment variable or `run-YYYYMMDDTHHMMSSZ-<hex>`) |
| `trace_id` | string | Optional 32-hex W3C trace ID extracted from incoming `traceparent` |
| `outcome` | string | On closing lines: `ok`, `partial`, or `failed` |
| `items_processed` | integer | Work count on worker tick and migration closing lines |
| `err_msg` | string | Error message, secrets scrubbed, when a line has an error or a non-`ok` outcome |
| `err_type` | string | Error class name or short code (secrets and URL query strings scrubbed) |

- Every worker tick logs one `worker.tick.completed` line, idle ones included. A failed ntfy send logs `alert.send.failed` at `warn`.
- Set `LOG_PRETTY=true` for colorized local development logs.
- Secret fields (`authorization`, `api_key`, `access_token`, `refresh_token`, `password`, `secret`, `token`, `cookie`, `session`, `x-internal-proxy-secret`) and URL query strings are redacted before serialization.

## Prometheus Metrics

`apps/worker` exposes `/metrics` on `127.0.0.1:8081` (kept off public `webhook-ingress` by default):

- `resale_http_requests_total{service,method,route,status_code}`
- `resale_http_request_duration_seconds{service,method,route}`
- `resale_worker_ticks_total{outcome}` (`ok` | `degraded` | `failed`)
- `resale_worker_tick_duration_seconds`
- `resale_worker_items_processed_total{kind}` (`manual_task` | `expired_reservation` | `sync_job`)

`apps/webhook-ingress` serves its own `/metrics` on a second port (`METRICS_PORT`, default `9102`), never on the public port. Do not route that port through the public proxy.

- `resale_webhook_http_requests_total{service,method,route,status_code}`
- `resale_webhook_http_request_duration_seconds{service,method,route}`

`docker/slo.yaml` holds the service objectives. Each names the metric it is measured from and the alert that fires on burn.

## Plugging into Your Stack

- **Grafana Alloy + Loki + Prometheus (for example, `observability-commons`):** Every service in [docker-compose.yml](../../docker-compose.yml) relies on the collector shipping every container by default, emits the canonical JSON envelope (`event`, string `level`, `request_id`, `run_id`), and exposes Prometheus scrape metrics at `worker:8081/metrics`. Set `OBSERVABILITY_LOGS=false` in `.env` to opt out.
- **OpenTelemetry (OTLP / Jaeger / Tempo / hosted Grafana):** Services echo a valid incoming W3C `traceparent` on the response and do not forward it on outbound calls. To export full spans with zero code changes, mount `@opentelemetry/auto-instrumentations-node` via `NODE_OPTIONS=--import @opentelemetry/auto-instrumentations-node/register` and standard `OTEL_EXPORTER_OTLP_ENDPOINT` environment variables.
- **Datadog / Vector / Fluent Bit / CloudWatch:** Point your container log collector at Docker JSON `stdout` — every line parses cleanly without custom regex grok rules.
