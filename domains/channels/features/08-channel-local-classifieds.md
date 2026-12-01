# Feature Spec 08 — Local Classifieds (Facebook Marketplace, OfferUp, Craigslist)

**Domain:** `channels`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 2 — **Strictly `assisted` only** (zero scraping / zero ban risk)
**Negotiation Level:** **Level 3** (Native Free-Text Local Chat + Time-Boxed `local_pickup` Reservations)

---

## 1. Philosophy: Stay 100% Native for Local Cash Marketplaces
Facebook Marketplace, OfferUp, and Craigslist aggressively block automation (CAPTCHAs, phone verification, instant shadowbans) and center on informal, **0%-fee local cash** pickups. Trying to bot Messenger or Craigslist chat creates fragility for zero upside. Instead, `channels/local-classifieds` makes using their **native apps effortless and safe** for 1-of-1 cross-listed items.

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
   - **No-show:** 2-hour reservation expiry fires `ntfy` nudge → 1-tap **"Release & Resume"** restores online listings automatically!

---

## 4. Acceptance Criteria
- [ ] `fb_marketplace`, `offerup`, and `craigslist` enforce `execution_mode = 'assisted'` and `binding_mode = 'non_binding'` at the adapter capability layer.
- [ ] Copy-packs apply `0%` local fee pricing, Craigslist 70-char title caps, and exclude private `items.notes`.
- [ ] Online sales elsewhere fire urgent `ntfy` delist alerts containing the bound FB/OfferUp/Craigslist listing URLs.
- [ ] Craigslist expiration reminders enqueue cleanly into `listings.manual_tasks` without auto-reposting.
