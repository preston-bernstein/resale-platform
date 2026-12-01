# Function: runGooseMigrations()

> **runGooseMigrations**(`pool`, `migrationsDirOrDirs`): `Promise`\<`string`[]\>

Applies forward-only Goose-format SQL migrations across all domain directories
with a connection-pinned `pg_advisory_lock`, per-file transactional DDL+tracking,
and SHA-256 checksum drift detection.

## Parameters

### pool

[`DbPool`](../interfaces/DbPool.md)

### migrationsDirOrDirs

`string` \| readonly `string`[]

## Returns

`Promise`\<`string`[]\>
