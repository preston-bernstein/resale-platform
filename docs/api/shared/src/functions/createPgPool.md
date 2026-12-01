# Function: createPgPool()

> **createPgPool**(`options`): [`DbPool`](../interfaces/DbPool.md)

Creates a hardened PostgreSQL connection pool with bounded query/connection timeouts,
`application_name` tagging for `pg_stat_activity`, and an idle-client error listener
so transient PostgreSQL restarts never crash the process with an unhandled `'error'` event.

## Parameters

### options

[`PgPoolOptions`](../interfaces/PgPoolOptions.md)

## Returns

[`DbPool`](../interfaces/DbPool.md)
