# Feature Spec 06 — Etsy Channel Adapter (Tier 1 API, Draft-First)

**Domain:** `channels`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 1 (`api`, `draft_only` default → opt-in `production`)
**Harvested From:** `resale-inventory/lib/connectors/etsy.ts` & `lib/etsyAuth.ts`

---

## 1. Capabilities Descriptor
- **Supported Categories:** `clothing`, `book`, `general`, `music_media`, `music_gear` *(items qualifying as vintage 20+ years, handmade, or craft supplies per Etsy policy)*
- **Negotiation Level:** **Level 0 (Assisted)** — Etsy's native "Make an Offer" max-discount threshold is managed in Shop Manager (not exposed in Open API v3)
- **Binding Mode:** `binding_payment_pending`
- **Supports Pause:** Yes (`state = 'inactive'` or `'draft'`)

---

## 2. Native APIs & Platform Constraints (Etsy Open API v3)

| Responsibility | Etsy v3 API Surface | Details |
| :--- | :--- | :--- |
| **Auth** | **OAuth 2.0 Authorization Code + PKCE** + mandatory `x-api-key: <keystring>:<shared_secret>` header | **1-hour access token TTL** — Feature 02's **proactive 80% refresh-ahead** (minute 48) + singleflight + CAS `token_version` is critical here! |
| **Listing CRUD (Draft-First)** | `POST /v3/application/shops/{shop_id}/listings`, `PATCH .../listings/{listing_id}`, `DELETE` | Harvested safety default: creates listings in `state = 'draft'` until connection `environment = 'production'` is explicitly enabled (avoids accidental `$0.20` listing fees during testing!). |
| **Photos** | `POST /v3/application/shops/{shop_id}/listings/{listing_id}/images` | Uploads ordered master photos from `inventory.item_photos` (up to 10 photos) |
| **Order & Sale Sync** | `GET /v3/application/shops/{shop_id}/receipts` (5-min poll) | Detects completed receipts, reconciles `listing_id`, triggers atomic `Sold` lock + cross-channel delist fan-out |
| **Negotiation (Native UI)** | Shop Manager → Make an Offer | Feature 02 (`native_rule_sync`) calculates exact max discount % (`floor((ask - floor) / ask * 100)`) as an assisted hint for Etsy's native Make an Offer setting |

---

## 3. Etsy-Specific Guardrails
- **Listing Fee Guard (`$0.20` per publish):** Never auto-relist or auto-publish from draft without explicit tenant opt-in (`environment = 'production'`), matching `resale-inventory`'s proven live-draft-only safeguard.
- **Vintage / Handmade Policy Check:** Adapter checks an eligibility flag/era metadata before publishing to avoid Etsy policy strikes on modern mass-produced electronics.

---

## 4. Acceptance Criteria
- [ ] OAuth 2.0 PKCE flow stores envelope-encrypted tokens in `channels.credentials` and proactively refreshes before the 1-hour expiry without concurrent refresh races.
- [ ] Every request attaches `x-api-key` and respects Etsy rate limits (`Retry-After`).
- [ ] Default `draft_only` connection creates/updates Etsy draft listings safely without incurring live publish charges.
- [ ] Paid receipts trigger atomic `inventory` `Sold` transition and cross-channel delisting.
