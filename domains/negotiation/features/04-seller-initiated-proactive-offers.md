# Feature Spec 04 — Seller-Initiated Proactive Offers

**Domain:** `negotiation`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`negotiation.outbound_offers`) + eBay Sell Negotiation API + Platform Rule Ledgers
**Goal:** Proactively convert watchers and likers into buyers using each marketplace's **native seller-initiated offer mechanism**—strictly respecting your `inventory` floor price and each platform's cooldown/discount rules.

---

## 1. Per-Service Native Proactive Offer Mechanics

| Channel | Native Mechanism | Execution Mode | Key Platform Rule Enforced |
| :--- | :--- | :--- | :--- |
| **eBay** | **Sell Negotiation API** (`GET /sell/negotiation/v1/find_eligible_items` → `POST /send_offer_to_interested_buyers`) | **Automatic (`api`)** | Targets watchers/cart-abandoners; default 4-day `offerDuration`; discount must stay `>= channel_floor_cents` (and typically `>= 5%` off ask). |
| **Poshmark** | **Offer to Likers (OTL)** | **Assisted** *(or opt-in `automated`)* | Must be **>= 10% below** the historical lowest OTL sent on that listing in the past **90 days** + required shipping discount. Ledger tracks 90-day floor so you never send an invalid or below-floor OTL. |
| **Mercari** | **Offer to Likers / Promote** | **Assisted** *(or native Smart Pricing)* | 10% drop per OTL; cooldown between offers; floor guard prevents crossing `channel_floor_cents`. |
| **Reverb** | **Direct Offers to Watchers** | **API / Assisted** | Respects `channel_floor_cents`; optional time-since-listed aging trigger. |
| **Depop / Grailed** | **Send Offer to Likers / Price Drop** | **Assisted** | Depop offers remain `non_binding`; Grailed 10% price drops bump listing visibility natively. |

---

## 2. Schema (`negotiation.outbound_offers`)

Append-only ledger of every proactive seller offer (both API-dispatched and assisted-confirmed), powering cooldowns and Poshmark's 90-day lowest-offer math:

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `channel_listing_id` | `UUID` | `NOT NULL` — composite FK to `listings.channel_listings` |
| `channel` | `TEXT` | `NOT NULL` |
| `offered_price_cents` | `INTEGER` | `NOT NULL CHECK (offered_price_cents >= 0)` |
| `shipping_discount_cents` | `INTEGER` | `NOT NULL DEFAULT 0` (used by Poshmark OTL net-payout checks) |
| `discount_pct_bps` | `INTEGER` | Discount relative to current `channel_price_cents` |
| `external_offer_id` | `TEXT` | Returned by eBay Negotiation API (nullable for assisted channels) |
| `status` | `TEXT` | `CHECK (status IN ('suggested','sent','accepted','expired','skipped_floor'))` |
| `expires_at` | `TIMESTAMPTZ` | For example, `+4 days` on eBay |
| `sent_at` | `TIMESTAMPTZ` | Timestamp sent/confirmed |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

---

## 3. Proactive Offer Rules & Guardrails

1. **Hard floor guard (including shipping subsidy):**
   $$\text{offered\_price\_cents} - \text{shipping\_discount\_cents} \ge \text{channel\_floor\_cents}$$
   If the next mandatory discount step (for example, Poshmark's 10% below 90-day low) would breach the floor, the engine sets the suggestion to `skipped_floor` and stops nudging—preventing accidental margin erosion.
2. **Item-state guard:** Only runs when `inventory.items.status = 'Listed'` and no `binding` inbound offer is currently being accepted.
3. **eBay Watcher Poller (Scheduled Job):** Periodically calls `find_eligible_items` (for example, every 4–6 hours). When eligible watchers exist and `proactive_offers_enabled = true` on the policy, computes the configured discount (clamped to `>= channel_floor_cents`) and dispatches `send_offer_to_interested_buyers` (or notifies for 1-click approval).
4. **Poshmark 90-Day OTL Calculator:** Queries `MIN(offered_price_cents)` over the last 90 days for that `channel_listing_id`, applies `-10%`, verifies it clears `channel_floor_cents + shipping_discount_cents`, and surfaces only valid OTL opportunities.

---

## 4. Acceptance Criteria
- [ ] `negotiation.outbound_offers` deploys with multi-tenant composite FKs and RLS.
- [ ] Pure calculator enforces `offered_price_cents - shipping_discount_cents >= channel_floor_cents` across all channels.
- [ ] Poshmark 90-day lowest-OTL query accurately computes the next legal OTL price or returns `skipped_floor`.
- [ ] eBay Sell Negotiation API flow avoids re-sending duplicate offers while a prior offer is still within its active `expires_at` window.
