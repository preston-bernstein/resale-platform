# NocoDB Setup & Companion PWA Workflow Guide

Per [ADR-0010](../architecture/adr/0010-postgresql-force-rls-and-disposable-nocodb.md), **NocoDB** acts as a disposable bulk spreadsheet and gallery skin over PostgreSQL, while the **Companion Operator PWA** (`apps/web`, port `8083`) handles mobile camera intake, EXIF-stripped photo uploads, offer decision cards, Tier-2 Copy Kits, local pickup holds, OAuth connects, and `ntfy` deep-links.

## 1. Connect NocoDB to PostgreSQL (`FORCE RLS` Pinned Role)

1. Start the stack (`docker compose up -d`) and open NocoDB (`http://127.0.0.1:8080` or `https://nocodb.<your-tailnet>`).
2. Create a new Base and choose **Connect to External Data Source → PostgreSQL**.
3. Enter the least-privilege pinned tenant credentials provisioned by `docker/postgres-init/01-init-dbs.sh`:
   - **Host:** `postgres`
   - **Port:** `5432`
   - **Database:** `resale`
   - **Username:** `nocodb_tenant_default`
   - **Password:** value of `NOCODB_TENANT_DEFAULT_PASSWORD` from `.env`
   - **Schemas to import:** `inventory`, `listings`, `negotiation`, `channels`
4. Keep **Sync schema** read-only (never run DDL migrations from NocoDB — `nocodb_tenant_group` has zero `DDL` or `DELETE` privileges on `inventory.items`).

## 2. Recommended NocoDB Views

- **Active Inventory:** Filter `inventory.items_usd_view` where `status = 'Listed'`.
- **Unlisted Drafts:** Filter `inventory.items_usd_view` where `status = 'Unlisted'`.
- **Cross-Channel Status:** Open `listings.item_channel_summary_view` to inspect live marketplace status per item.
- **Manual Tasks Queue:** Filter `listings.manual_tasks` where `status = 'open'` (updating `status = 'completed'` in NocoDB is reconciled automatically on the next worker tick).
- **Open Offers & Conflicts:** Inspect `negotiation.active_offers_view` and `listings.sale_conflicts` (`resolved_at IS NULL`).

## 3. Live Parity Between NocoDB and the Companion PWA

- Any price or description edit saved in **either NocoDB or the Companion PWA** writes an immutable row to `inventory.outbox_events` via PostgreSQL trigger.
- `apps/worker` drains `inventory.outbox_events` continuously and marks active listings stale, enqueueing Tier-1 API sync jobs and Tier-2 manual tasks automatically.
- All complex multi-table workflows (photo upload with Sharp EXIF/GPS stripping, 1-of-1 offer accept, local pickup reservations, OAuth PKCE connect, and 1-tap `ntfy` actions) run through `apps/worker` and the Companion PWA.
