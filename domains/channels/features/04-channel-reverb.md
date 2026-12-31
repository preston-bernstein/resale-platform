# Feature Spec 04 — Reverb Channel Adapter (Tier 1 API)

This spec defines the Reverb adapter, so the `channels` domain can publish and manage listings on Reverb.

**Domain:** `channels`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 1 (`api`, Sandbox + Production)
**Target Vertical:** `music_gear` (instruments, pedals, synths, studio & audio gear)

---

## 1. Capabilities Descriptor
- **Supported Categories:** `music_gear` only (`UnsupportedCategoryError` for other categories)
- **Negotiation Level:** **Level 0** (`offers_enabled` flag) + **Level 1** (Full Reverb Offers API)
- **Binding Mode:** `binding_payment_pending` (offer acceptance commits the buyer to checkout; item transitions to `Sale Pending` until order payment confirms)
- **Supports Pause:** Yes (end/draft listing or set inventory `0`)

---

## 2. Native APIs Used ("Closest to the Service")

Reverb exposes a HAL+JSON (`application/hal+json`) hypermedia REST API (`Accept-Version: 3.0`):

| Responsibility | Reverb API Surface | Details |
| :--- | :--- | :--- |
| **Auth** | OAuth 2.0 Bearer (multi-tenant) or Personal Access Token (`X-Auth-Token`) | Stored via Feature 02 envelope encryption |
| **Listing CRUD** | `POST/PUT /api/listings`, `GET /api/listings/{id}` | Maps `inventory.music_gear_details` (`make`, `model`, `year_or_era`, `finish`, Reverb condition UUID **1:1 with zero lossy translation!**) |
| **Level 0 Toggle** | `offers_enabled` boolean on listing payload | Enabled whenever `negotiation.policies.offers_enabled = true` |
| **Level 1 Offers API** | `GET /api/my/offers`, `POST /api/offers/{id}/accept`, `/decline`, `/counter` | Full programmatic accept/counter/decline driven by `negotiation/` Feature 03 + unified 1-of-1 `reservations` mutex. |
| **Order & Webhook Sync** | `GET /api/my/orders/selling/all` + `/api/webhooks/registrations` | Programmatic webhook registration for listing/order/offer events + 5-min polling fallback |

---

## 3. Channel-Specific Safeguards
- **1-of-1 Reservation Before Accept:** Adapter never calls `POST /api/offers/{id}/accept` directly—it is invoked strictly inside the Feature 03 Saga Pivot step *after* `negotiation.reservations` locks the item.
- **Shipping Profile Mapping:** Reverb requires a shipping profile or explicit shipping rate per region; stored in connection metadata so `inventory` stays free of Reverb shipping profile IDs.
- **Unpaid Offer Expiry:** If an accepted Reverb offer is not paid within the configured hold window, the reservation expiry sweeper alerts via `ntfy` before releasing paused cross-listings.

---

## 4. Acceptance Criteria
- [ ] `music_gear_details` condition grades map 1:1 to Reverb's official condition UUIDs with zero fallback ambiguity.
- [ ] Listing create, price update, end/delist, and `getRemoteState` work cleanly against Reverb Sandbox (`sandbox.reverb.com`).
- [ ] Incoming Reverb offers ingest idempotently into `negotiation.threads` + `negotiation.offer_events`, and accept/counter/decline actions execute through Reverb's official Offers API.
- [ ] Inbound order confirmation atomically marks `inventory.items` `Sold` and triggers delist fan-out on eBay/FB/Craigslist.
