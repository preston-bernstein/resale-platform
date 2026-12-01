# Feature Spec 03 — eBay Channel Adapter (Tier 1 API)

**Domain:** `channels`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 1 (`api`, Sandbox-first → Production)
**Harvested From:** `resale-inventory/lib/connectors/ebay.ts` (sandbox gating & OAuth patterns)

---

## 1. Capabilities Descriptor
- **Supported Categories:** `book`, `clothing`, `electronics`, `music_media`, `music_gear`, `general`
- **Negotiation Level:** **Level 0** (native server-side auto-accept & auto-decline) + **Level 1** (Best Offer & Sell Negotiation API)
- **Binding Mode:** `binding_instant` (when buyer auto-pay required) / `binding_payment_pending`
- **Supports Pause:** Yes (Out-of-Stock control / quantity `0` preserves listing history & watchers!)

---

## 2. Native APIs Used ("Closest to the Service")

| Responsibility | Official eBay API | Key Endpoints / Fields |
| :--- | :--- | :--- |
| **Auth** | eBay OAuth 2.0 (Authorization Code Grant) | Access + refresh tokens stored via Feature 02 (singleflight + CAS `token_version`) |
| **Listing CRUD & Pause** | Sell Inventory API (`/sell/inventory/v1`) | `inventory_item`, `offer` (publish, update price, set quantity `0` to pause, withdraw/end to delist) |
| **Level 0 Native Rules** | Metadata + Offer / Trading Best Offer fields | Verify eligibility via `GET /sell/metadata/v1/marketplace/{id}/get_negotiated_price_policies`; push `BestOfferEnabled`, `BestOfferAutoAcceptPrice`, `MinimumBestOfferPrice` |
| **Level 1 Inbound Offers** | Best Offer endpoints | Fetch/accept/counter/decline offers in Band 2 or offers with buyer comments (which bypass eBay Level 0 auto-accept!) |
| **Level 1 Proactive Offers** | Sell Negotiation API (`/sell/negotiation/v1`) | `GET /find_eligible_items` → `POST /send_offer_to_interested_buyers` (4-day default `offerDuration`) |
| **Order & Sale Sync** | Fulfillment API (`/sell/fulfillment/v1/order`) + Notification API | Webhook + 5-min polling fallback; ECDSA verification via `x-ebay-signature` + cached public key from `/commerce/notification/v1/public_key/{kid}` |

---

## 3. Sandbox-First & Edge-Case Rules
- **Sandbox Gate (Harvested):** Default environment is `'sandbox'` (`api.sandbox.ebay.com`); integration tests run against eBay Sandbox credentials and skip cleanly when unconfigured.
- **Buyer-Comment Quirk:** eBay routes offers with attached buyer notes to manual review even when `>= BestOfferAutoAcceptPrice`—adapter preserves `buyer_message` so `negotiation/` escalates to `awaiting_review`.
- **Category Policy Check:** Not all eBay categories allow Best Offer; adapter caches `get_negotiated_price_policies` per category ID so invalid rule pushes fail gracefully as `unsupported` instead of looping retries.

---

## 4. Acceptance Criteria
- [ ] Passes create, price-update, pause (`qty=0`), delist, and `getRemoteState` contract tests against eBay Sandbox.
- [ ] Pushes `BestOfferAutoAcceptPrice` and `MinimumBestOfferPrice` automatically on `item.price_bounds_changed`.
- [ ] Verifies eBay `x-ebay-signature` ECDSA webhooks against raw body bytes before enqueueing.
- [ ] Runs `find_eligible_items` / `send_offer_to_interested_buyers` strictly clamped above `channel_floor_cents`.
