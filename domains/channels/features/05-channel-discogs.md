# Feature Spec 05 — Discogs Channel Adapter (Tier 1 API)

This spec defines the Discogs adapter, so the `channels` domain can publish and manage listings on Discogs.

**Domain:** `channels`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 1 (`api`)
**Target Vertical:** `music_media` (vinyl LPs, 7", CDs, cassettes)

---

## 1. Capabilities Descriptor
- **Supported Categories:** `music_media` only (`UnsupportedCategoryError` for other categories)
- **Negotiation Level:** **Level 0** (`allow_offers` boolean via API) + **Level 2** (5-day single-round accept/decline in Discogs UI — **no native counter-offers!**)
- **Binding Mode:** `binding_payment_pending` (buyer must pay invoice; unpaid orders cancel per seller settings)
- **Supports Pause:** Yes (`status = 'Draft'` hides the listing without losing release linkage!)

---

## 2. Native APIs & Platform Constraints

| Responsibility | Discogs REST API Surface | Details |
| :--- | :--- | :--- |
| **Auth** | Personal Access Token (`Authorization: Discogs token=...`) or OAuth 1.0a (multi-tenant) | Stored via Feature 02 envelope encryption |
| **Mandatory `User-Agent`** | Unique `User-Agent: ResalePlatform/1.0 +https://...` on **every** request | Generic or missing `User-Agent` is rejected by Discogs |
| **Rate-Limit Pacing** | Moving average **60 req/min** authenticated | Adapter reads `X-Discogs-Ratelimit-Remaining` on every response and backs off smoothly before hitting `0` |
| **Listing CRUD & Pause** | `POST /marketplace/listings`, `POST/DELETE /marketplace/listings/{id}`, `GET /marketplace/listings/{id}` | Requires `discogs_release_id`, exact Goldmine `condition` & `sleeve_condition` (**1:1 native match with `inventory.music_media_details`**), `price`, `status` (`For Sale` / `Draft`), `allow_offers`, `external_id` (`item.id`), `location` (`locations.code`)! |
| **Level 0 Native Rules** | `allow_offers` boolean | Automatically set to `true` when `offers_enabled AND channel_floor_cents < channel_price_cents`, `false` when firm |
| **Order & Sale Sync** | `GET /marketplace/orders` (polling every 5 min) | Discogs lacks standard webhooks; lightweight poller checks `status IN ('Payment Received','New Order','Buyer Contacted')` and triggers atomic `Sold`/`Sale Pending` lock |

> **Nice Native Bonus:** Discogs natively supports `external_id` (we pass `inventory.items.id`) and `location` (we pass `inventory.locations.code`) directly on every Discogs listing!

---

## 3. Negotiation Reality (5-Day Single Offer)
Discogs offers are strictly **1-round accept or decline** within 5 days—no counter-offer button and no server-side auto-accept threshold API.
- `negotiation/` sets `supportsCounter = false` for Discogs so Band 2 offers always surface as a clean **Accept / Decline** Decision Card showing net payout after Discogs' ~9% fee + PayPal/Stripe fee.

---

## 4. Acceptance Criteria
- [ ] Every HTTP request sends the compliant custom `User-Agent` and dynamically paces using `X-Discogs-Ratelimit-Remaining`.
- [ ] `music_media_details` Goldmine media/sleeve grades, `external_id`, and `location` map 1:1 to Discogs API fields.
- [ ] Changing `floor_price_cents` to equal `listing_price_cents` flips `allow_offers = false` automatically.
- [ ] Switching item to `Sale Pending` updates Discogs listing `status = 'Draft'`; reverting restores `'For Sale'`.
- [ ] Order poller detects new paid orders and triggers immediate delist fan-out on eBay/FB/local channels.
