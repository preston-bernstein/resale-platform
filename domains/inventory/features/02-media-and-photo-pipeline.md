# Feature Spec 02 — Media & Photo Pipeline

**Domain:** `inventory`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`inventory.item_photos`) + Decoupled Homelab Storage (Local Volume or S3/MinIO)
**Harvested From:** `resale-inventory` (`item_photos`, `lib/imageOptimize.ts`, `docs/phone-qr-handoff`)

---

## 1. Goal
Store ordered, high-clarity master photos for each 1-of-1 item **outside of NocoDB's internal attachment store** so that:
- Swapping out NocoDB never requires migrating or untangling proprietary image blobs.
- Phone-captured item photos are quick to ingest on your homelab (including optional QR phone handoff over Tailscale/LAN).
- Downstream marketplace adapters (`channels/`) can read master photos from a predictable path/key and transform them on-demand to meet each marketplace's size/aspect requirements.

---

## 2. Schema (`inventory.item_photos`)

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL` |
| `item_id` | `UUID` | `NOT NULL` — composite FK `(tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT` |
| `storage_key` | `TEXT` | `NOT NULL` — deterministic relative path: `<tenant_id>/<item_id>/<photo_id>.<ext>` |
| `mime_type` | `TEXT` | `NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp'))` |
| `width_px` | `INTEGER` | `CHECK (width_px IS NULL OR width_px > 0)` |
| `height_px` | `INTEGER` | `CHECK (height_px IS NULL OR height_px > 0)` |
| `size_bytes` | `INTEGER` | `CHECK (size_bytes IS NULL OR size_bytes > 0)` |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` (`0` = primary cover photo) |
| `alt_tag` | `TEXT` | Optional short label (e.g., `front`, `tag`, `flaw`, `serial`, `matrix_runout`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes:** `(tenant_id, item_id, sort_order)` and `UNIQUE (tenant_id, storage_key)`.
- **RLS:** Enabled via `tenant_id` matching `app.current_tenant_id`.

---

## 3. Storage Backend Boundary (Swappable)

A thin storage adapter contract supports two interchangeable backends via env config:
1. **Default (Homelab Simple):** Local filesystem mount (e.g., `/data/media/<storage_key>`), served read-only over LAN/Tailscale by your homelab reverse proxy (Caddy/Nginx) so NocoDB can render thumbnails via clean URLs.
2. **Optional Upgrade (S3-Compatible):** Self-hosted **MinIO** or Garage bucket using the **exact same `storage_key`**—upgrading from local disk to S3 requires zero DB changes (`rclone copy` + flip one env var).

---

## 4. Optimization & Phone Intake Handoff (Harvested)

### Master Photo Normalization
Carry forward the proven defaults from `resale-inventory/lib/imageOptimize.ts`, upgraded with server-side privacy enforcement:
- Max longest edge: **`1600px`** (high enough for eBay/Reverb/Poshmark zoom, light enough for fast uploads).
- Format: **JPEG @ quality `0.82`**.
- **Mandatory server-side EXIF/GPS stripping:** Even though browser uploads optimize client-side, the server ingest endpoint **always strips EXIF/GPS metadata** before writing to `/data/media/` so scripts or direct uploads can never leak home coordinates!
- **Private LAN/Tailscale-only media serving:** Media thumbnail HTTP serving is strictly bound to LAN/Tailscale (never exposed on the public webhook ingress tunnel).
- Never upscale or replace an original if the re-encoded file is larger (while still stripping EXIF).

### Ephemeral QR Phone Photo Handoff (Optional Companion Micro-Tool)
Keep the QR-code phone upload flow from `resale-inventory` **decoupled** as a tiny standalone upload endpoint/container rather than bloating the core UI:
- `inventory.phone_pairing_tokens`: `id`, `tenant_id`, `item_id` (composite FK), `token_hash` (64-char SHA-256 hex; raw token shown once in QR), `status` (`active` / `ended`), `expires_at` (`created_at + 15 min`), `first_accessed_at`.
- Constraint: partial unique index `(tenant_id, item_id) WHERE status = 'active'` (one active handoff per item).
- Phone scans QR over Tailscale/LAN → captures & optimizes photos in browser → uploads straight to media storage + inserts `inventory.item_photos` rows.

---

## 5. Marketplace Export Presets (Boundary Note)
`inventory` stores **one clean master set** per item. Marketplace-specific quirks stay out of `inventory` and are applied on-the-fly by `channels/` at publish time (e.g., Poshmark 1:1 square padding, eBay max 24 photos, Mercari max 12 photos, Craigslist 24-photo limit).

---

## 6. Acceptance Criteria
- [ ] `inventory.item_photos` and `inventory.phone_pairing_tokens` migrations apply cleanly with composite tenant FKs and RLS.
- [ ] Master photos live at `<tenant_id>/<item_id>/<photo_id>.jpg` with EXIF GPS stripped and max `1600px` longest edge.
- [ ] NocoDB displays photo previews via URL without taking ownership of the underlying files.
- [ ] Explicit photo removal (`DELETE FROM inventory.item_photos`, e.g., replacing a blurry shot) emits `item.photo_deleted` so the media GC worker removes the orphaned file from storage (items themselves are soft-retired via `Removed`/`Discarded`, never hard-deleted).
