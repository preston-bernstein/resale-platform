# Feature Spec 05 — Assisted Negotiation & Local Pickup Reservations (Levels 2 & 3)

**Domain:** `negotiation`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`negotiation.threads`, `negotiation.offer_events`, `negotiation.reservations`) + NocoDB Decision View + `ntfy`
**Goal:** Give you fast, disciplined negotiation support on marketplaces where haggling happens inside the native app or chat (Poshmark, Grailed, Depop, Mercari, Discogs, Facebook Marketplace, OfferUp, Craigslist) **without fragile chat scraping**—and protect your 1-of-1 listings using the same time-boxed **Reservation Pattern** as Level 1.

---

## 1. The Assisted Decision Card (Levels 2 & 3)

Whenever you receive an offer in a Tier 2 app or local DM (or a Level 1 offer with a buyer comment that escalated to `awaiting_review`), the system computes a Decision Card (viewable in NocoDB or pushed via `ntfy`):
- **Offer Gross:** for example, `$60.00` on Poshmark vs. `$60.00` local cash on Facebook Marketplace
- **Channel Fees:** for example, `-$12.00` (Poshmark 20%) vs. `$0.00` (local cash)
- **Estimated Net Payout:** `$48.00` vs. `$60.00` compared directly against `acquisition_cost_cents` and `target_net_floor_cents`
- **Recommended Action:** `ACCEPT` / `COUNTER $68` / `DECLINE (below floor by $7)`
- **Binding & Pivot Warning:** Explicitly flags **`NON-BINDING (Depop / Local)`** so you never trigger premature cross-channel delisting before cash/payment clears
- **Canned Local Replies (Level 3):** Polite deterministic reply templates (for example, *`"Thanks! Lowest I can do for local cash pickup today is $65."`*). Facebook Marketplace inbox replies use the same deterministic rules: one counter at most, never below floor, no links or private addresses, and risky or ambiguous messages go to manual review. *(Any future optional local Ollama draft helper is strictly clamped by the deterministic Policy Engine and never auto-sends.)*

---

## 2. Time-Boxed Local Pickup Reservations (`kind = 'local_pickup'`)

Instead of maintaining a separate `local_holds` table, local meetups for **Facebook Marketplace, OfferUp, and Craigslist** reuse **`negotiation.reservations`** (Feature Spec 03) with `kind = 'local_pickup'`—giving you the exact same 1-of-1 mutual exclusion across online APIs and local cash buyers.

### Local Pickup Saga Flow (Atomic Homelab Operator Action)
All 1-tap reservation actions (`Start`, `Mark Sold`, `Release`) execute through the private LAN/Tailscale-only homelab operator endpoint (protected by Authentik/Tailscale, running as `resale_app` with pinned `tenant_id`) so `negotiation.reservations` and `inventory.items.status` always update inside **one atomic PostgreSQL transaction**—never requiring manual two-table edits in NocoDB:

1. **Compensatable Step — Start Pickup Reservation (1-tap action):**
   - Inserts `negotiation.reservations` (`kind = 'local_pickup'`, `status = 'active'`, `expires_at = now() + interval '2 hours'` or meetup time + 30 min, `agreed_price_cents`).
   - Transitions `inventory.items.status` → `'Sale Pending'` → `listings` pauses Tier 1 channels (eBay/Reverb/Discogs/Etsy).
   - Because `idx_reservations_one_active_per_item` enforces one active reservation per item, an automated Reverb/eBay offer **cannot** sneak through while your local buyer is driving over.
2. **Pivot Step — Buyer Pays Cash:**
   - Seller taps **"Mark Sold"** → reservation transitions to `converted_sold`, `inventory.items` transitions to `Sold` (`sale_price_cents = agreed_price_cents`, `sale_platform = channel`) → `listings` executes full delist fan-out.
3. **Compensation — Buyer Ghosts (`now() > expires_at`):**
   - Reservation expiry sweeper fires an **ntfy** prompt (*"Local reservation on Vintage Synth expired — did buyer show up?"*) with 1-tap **"Release & Resume Online Listings"** (or optional auto-release after grace period).
   - Marks reservation `expired`/`released` → reverts `inventory.items.status` `'Sale Pending'` → `'Listed'` → `listings` resumes paused online channels.

---

## 3. Depop & Non-Binding Offer Rule
Because **Depop** offers are `non_binding` until checkout completes:
- Logging an accepted Depop offer appends an `accepted` event to `negotiation.offer_events` (`binding_mode = 'non_binding'`), **without** inserting a reservation or pausing/delisting other marketplaces.
- Only confirmed payment crosses the **Pivot Step** to mark the item `Sold` and trigger delist fan-out.

---

## 4. Acceptance Criteria
- [ ] Decision card calculation accurately reflects channel fees (`0%` local vs. `8–20%` marketplace) and net profit over `acquisition_cost_cents`.
- [ ] Starting a `local_pickup` reservation blocks concurrent Level 1 API auto-accepts via `idx_reservations_one_active_per_item` and pauses online channels.
- [ ] Releasing/expiring a no-show reservation fires an `ntfy` prompt and cleanly resumes paused listings.
- [ ] Accepting a `non_binding` offer (Depop or unconfirmed local DM) never creates a reservation or triggers cross-channel delists.
