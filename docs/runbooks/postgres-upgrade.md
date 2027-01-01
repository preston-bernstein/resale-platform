# Move a Compose database from PostgreSQL 18 to 17

Compose ran PostgreSQL 18. It now runs 17, the same major as the live cluster. PostgreSQL 17 cannot
open an 18 data volume, and the `postgres` container stops with a "directory exists but is not empty"
error. Move the data with a dump and a restore. The Kubernetes deployment runs 17 and needs none of this.

Run these steps in the repository folder. Step 4 deletes the old data, so do not skip step 3.

## 1. Stop the services that write

```bash
docker compose stop web worker webhook-ingress nocodb postgres-backup
```

## 2. Dump both databases from the running 18 server

Do this before you update the repository. If you already updated it, check out the old commit first.

```bash
mkdir -p upgrade
docker compose exec -T postgres pg_dump -U postgres resale | gzip > upgrade/resale.sql.gz
docker compose exec -T postgres pg_dump -U postgres nocodb_meta | gzip > upgrade/nocodb_meta.sql.gz
docker compose exec -T postgres pg_dumpall -U postgres --globals-only > upgrade/globals.sql
```

The globals file lists the roles. The init script makes the standard roles again. Copy any role that you
added by hand from this file.

## 3. Check that the dumps restore on PostgreSQL 17

Update the repository, then run the restore check. It loads the newest dump into a throwaway 17
server and prints the row counts. It must end with `Restore smoke PASSED`.

```bash
git pull
touch upgrade/resale.sql.gz
bash scripts/restoreSmoke.sh upgrade
```

## 4. Replace the data volume

```bash
docker compose down
docker volume rm "$(docker volume ls -q --filter name=pg_data)"
docker compose up -d --wait postgres
```

## 5. Restore

```bash
gzip -dc upgrade/resale.sql.gz | docker compose exec -T postgres psql -U postgres -d resale -v ON_ERROR_STOP=1 -q
gzip -dc upgrade/nocodb_meta.sql.gz | docker compose exec -T postgres psql -U postgres -d nocodb_meta -v ON_ERROR_STOP=1 -q
docker compose up -d --build
```

## 6. Check the result

`docker compose ps` shows every service healthy. Delete `upgrade/` when you are satisfied. It holds a
full copy of the data.

## Backup folder ownership

The backup service now runs as your user, not as root. Give it the files the old image wrote:

```bash
sudo chown -R "$(id -u):$(id -g)" backups
```

Add `BACKUP_UID` and `BACKUP_GID` to `.env` if your ids are not 1000. The old `SCHEDULE` setting is
gone: the service takes one backup per UTC day and checks every hour (`BACKUP_CHECK_SECONDS`).
