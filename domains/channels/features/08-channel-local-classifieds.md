# Feature Spec 08 — Local Classifieds (Facebook Marketplace, OfferUp, Craigslist)

**Domain:** `channels`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 2 — `assisted` default; Facebook Marketplace also supports opt-in `automated`
**Negotiation Level:** **Level 3** (Native Free-Text Local Chat + Time-Boxed `local_pickup` Reservations)

---

## 1. Philosophy: Stay 100% Native for Local Cash Marketplaces
Facebook Marketplace, OfferUp, and Craigslist aggressively block automation (CAPTCHAs, phone verification, instant shadowbans) and center on informal, **0%-fee local cash** pickups. OfferUp and Craigslist stay `assisted` only. Facebook Marketplace keeps `assisted` as its default and adds opt-in `automated` listing and inbox replies behind consent, pacing and dry-run gates. Its recipe selectors and inbox GraphQL shape are unverified until a real signed-in account runs them.

---

## 2. Per-Service Profiles & Copy-Pack Rules

| Channel | Categories | Fee Profile | Listing Quirks Handled in Copy-Pack | Native Lifecycle |
| :--- | :--- | :--- | :--- | :--- |
| **Facebook Marketplace** | Multi-category | `0%` local cash *(shipped fee profile optional)* | Clean title + neighborhood pickup note + ordered photos; supports deep link to active listing for 1-tap "Mark as Pending" / "Mark as Sold" | Optional 7-day native "Renew listing" reminder |
| **OfferUp** | Multi-category | `0%` local cash | Concise mobile-first description + local meetup availability; quick bind of OfferUp listing URL | Manual mark sold / archive on delist alert |
| **Craigslist** | Multi-category (great for `music_gear`, `electronics`, `general`) | `0%` local cash (flat `$0` in most for-sale categories) | Enforces `70`-char title limit, plain-text clean formatting (no broken HTML), neighborhood/cash-only boilerplate | **Native expiry tracking:** enqueues low-urgency `relist_reminder` in `listings.manual_tasks` before 7/30/45-day post expiry |

---

## 3. End-to-End Local Workflow (Tying All 4 Domains Together)
1. **Cross-List (`listings`):** Copy-pack generates a **0%-fee local price** (often lower than your 13–20%-fee eBay/Poshmark ask while yielding the exact same net payout!) + clean text + ordered photos. Paste into FB/OfferUp/Craigslist and paste back the listing URL.
2. **Haggle (`negotiation` Level 3):** Open the item's Decision Card in NocoDB (shows 0%-fee ask, counter steps, hard walk-away floor, and polite canned replies—never letting a lowball push you below floor).
3. **Buyer En Route (`negotiation.reservations`):** Tap **"Start 2h Local Pickup Reservation"** → atomically locks the 1-of-1 item (`Sale Pending`) and pauses eBay/Reverb/Discogs/Etsy so nobody buys it online while the buyer drives over.
4. **Sold or Ghosted:**
   - **Cash in hand:** Tap **"Mark Sold"** (`sale_platform = 'fb_marketplace' | 'offerup' | 'craigslist'`) → immediately delists eBay/Reverb/Discogs/Etsy and fires urgent `ntfy` checklist for any remaining local posts.
   - **No-show:** 2-hour reservation expiry fires `ntfy` nudge → 1-tap **"Release & Resume"** restores online listings automatically.

---

## 4. Acceptance Criteria
- [x] `fb_marketplace` defaults to `assisted` with opt-in `automated`; `offerup` and `craigslist` stay `assisted` only; all three keep `binding_mode = 'non_binding'`.
- [ ] Copy-packs apply `0%` local fee pricing, Craigslist 70-char title caps, and exclude private `items.notes`.
- [ ] Online sales elsewhere fire urgent `ntfy` delist alerts containing the bound FB/OfferUp/Craigslist listing URLs.
- [ ] Craigslist expiration reminders enqueue cleanly into `listings.manual_tasks` without auto-reposting.

---

## 5. Facebook Marketplace Opt-In Automation

Facebook Marketplace adds a fifth code-recipe channel (`fb_marketplace`) alongside Poshmark, Mercari, Depop and Grailed.

- **Listing CRUD:** publish, price/details edit, pause/resume and delist through the same sidecar engine. The create recipe uploads photos, optionally clicks Facebook's free **Create listing details** Meta AI button when offered, then writes the canonical resale-platform title, price and description so listings stay in sync with every other channel.
- **Meta AI free features:** the recipe uses Marketplace's built-in AI listing draft when present. Meta's own AI auto-replies can remain on for routine availability questions; the platform's inbox sync reads the newest message per thread, so a Meta AI reply counts as answered and the deterministic responder skips it. Meta Business Agent is an optional Messenger/Instagram/WhatsApp business-page tool, not required for the recipe.
- **Guarded inbox replies:** `POST /api/channels/fb_marketplace/automation/inbox/sync` reads Marketplace GraphQL responses through the sidecar and stores new buyer messages in `channels.facebook_inbox_messages`. Deterministic replies answer availability, pickup, condition and shipping questions, accept at the item's `auto_accept_price_cents`, counter once inside the item's floor-to-ask band, and decline below the floor. Links, phone numbers, emails, off-platform payment, shipping offers, ambiguous amounts and unmatched listings go to `needs_review` with no send.
- **Coordinated writes:** replies and listing jobs share the channel cap (`10` actions per `24h`) and circuit breaker. Accepted offers create the same 1-of-1 `local_pickup` reservation and negotiation thread as manual accepts, so other channels pause through the existing fan-out.

Run it from [the Facebook Marketplace runbook](../../../docs/runbooks/facebook-marketplace.md).
