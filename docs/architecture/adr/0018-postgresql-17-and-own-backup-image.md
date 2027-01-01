---
id: "0018"
status: accepted
tool: PostgreSQL 17 backup image
reason: No maintained backup image publishes release tags for the major that production runs.
custom_reason: The official image has pg_dump but no schedule or rotation, and the maintained images that add them publish no release tags. One short script adds both.
sources:
  - https://hub.docker.com/r/prodrigestivill/postgres-backup-local/tags
  - https://hub.docker.com/_/postgres/tags
recheck: 2027-06-01
---
# 0018: PostgreSQL 17 Everywhere, and a Backup Image of Our Own

## Decision

Compose, the tests and the restore check run PostgreSQL 17, the major of the live cluster. Where
earlier records say PostgreSQL 18, read 17. Nothing in the schema needs 18.

Compose backups come from `docker/Dockerfile.backup`: the official `postgres:17.x-alpine` image plus
`docker/postgres-backup/backup.sh`. `pg_dump` then matches the server, and the tag names a release.

## Alternatives

- `prodrigestivill/postgres-backup-local` publishes a major tag and one tag per build commit. Neither
  names a PostgreSQL release.
- `kartoza/pg-backup` tags carry a PostGIS version and a date, and the image carries PostGIS.

## Cost

The script is ours to maintain. It writes the same `last`, `daily`, `weekly` and `monthly` files as
the image it replaces. `scripts/tests/postgresBackup.bats` tests it, and the weekly restore drill runs
it.

## Moving an existing database

See [the upgrade runbook](../../runbooks/postgres-upgrade.md).
