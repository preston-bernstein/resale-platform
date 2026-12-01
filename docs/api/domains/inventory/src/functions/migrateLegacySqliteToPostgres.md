# Function: migrateLegacySqliteToPostgres()

> **migrateLegacySqliteToPostgres**(`params`): `Promise`\<[`LegacyMigrationSummary`](../interfaces/LegacyMigrationSummary.md)\>

Idempotent, read-only-source migration from legacy SQLite (`inventory.db`) + photos into PostgreSQL.

## Parameters

### params

#### legacyPhotosDir?

`string`

#### pgPool

[`DbPool`](../../../../shared/src/interfaces/DbPool.md)

#### sqlitePath

`string`

#### targetMediaDir?

`string`

## Returns

`Promise`\<[`LegacyMigrationSummary`](../interfaces/LegacyMigrationSummary.md)\>
