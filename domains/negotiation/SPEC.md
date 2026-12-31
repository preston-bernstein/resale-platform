# Negotiation Domain — Concept Spec

**Domain:** `negotiation`
**Status:** Implemented (Design Reference: live schema in [migrations/](./migrations/), live API in [docs/api/](../../docs/api/README.md))
**Scope:** Handling buyer-initiated offers, counter-offers, seller-initiated offers, and local haggling across 11+ marketplaces **as close to each service's native capabilities as possible**—without double-accepting a 1-of-1 item or selling below your floor.

---

## 1. Architectural Grounding (Why This Shape)

Because we do not control eBay, Reverb, Discogs, Depop, or Facebook Marketplace, global Two-Phase Commit (2PC) across marketplaces is impossible. This domain combines five established architectural patterns sized cleanly for a `<100`-item homelab:

1. **Memories, Guesses, and Apologies (Pat Helland) & Async Compensation (Gregor Hohpe, EIP):** PostgreSQL holds our local *memory*; pushing native auto-accept rules while cross-listed is a calculated *guess*; explicit conflict/compensation paths handle the rare *apology*.
2. **Saga Pattern with Reservation & Explicit Pivot Transaction (Chris Richardson):** Every negotiation splits cleanly into **compensatable steps** (counter-offers, time-boxed reservations, pausing other channels), one **pivot step** (confirmed *binding* acceptance or cash received), and **retriable steps** (delist fan-out, superseding competing offers).
3. **Immutable Append-Only Ledger + Optimistic Concurrency Control (OCC):** Offer history is never overwritten in place; each buyer–seller negotiation is a versioned `thread` backed by append-only `offer_events`.
4. **3-Layer Separation (State Machine vs. Policy Engine vs. Strategy/Messaging):** Lifecycle transitions/TTLs, deterministic financial guardrails, and edge messaging (including any future optional local LLM) are strictly decoupled—edge messaging is always hard-clamped by the Policy Engine.
5. **Anti-Corruption Layer & Capability Ports (Eric Evans / Alistair Cockburn):** Proprietary rules stay inside `channels/` adapters; policy execution is pushed to the edge of the ACL wherever the marketplace supports native rules.

---

## 2. The 4-Level "Closest to the Service" Delegation Ladder

| Level | Mechanism | Marketplaces | What `negotiation` Does |
| :--- | :--- | :--- | :--- |
| **Level 0 — Native Server-Side Rules** *(Closest)* | Platform enforces thresholds on its own servers | **eBay** (`BestOfferAutoAcceptPrice`, `MinimumBestOfferPrice`), **Discogs** (`allow_offers`), **Mercari** (Smart Pricing floor), **Etsy** (Make an Offer max %) | Pushes fee-adjusted bounds from `inventory` into each platform whenever price bounds change. Zero homelab runtime for clear-cut offers. |
| **Level 1 — Official Offer APIs** | Official REST/webhook endpoints for incoming & outgoing offers | **Reverb** (Offers API: get/accept/decline/counter), **eBay** (Best Offer edge cases + Sell Negotiation API to watchers) | Evaluates offers against policy bands and executes `accept` / `counter` / `decline` / `send_offer` via official APIs guarded by a unified 1-of-1 Reservation. |
| **Level 2 — Structured Native Offer UI (Assisted)** | Structured offer buttons, no public offer API | **Poshmark**, **Grailed**, **Depop**, **Mercari** (buyer offers), **Discogs** (5-day accept/decline) | Computes exact net payout after channel fees, tracks platform quirks (Poshmark 90-day OTL 10% rule, Depop non-binding risk), and surfaces an instant Accept/Counter/Decline card. |
| **Level 3 — Free-Text Local Chat (Assisted)** | Informal DM haggling, 0% local cash | **Facebook Marketplace**, **OfferUp**, **Craigslist** | Never scrapes chat; provides a per-item 0%-fee counter-offer cheat sheet + 1-tap **time-boxed Reservation** (`local_pickup`) so other channels pause only while a buyer is en route. |

---

## 3. Saga Lifecycle & Binding vs. Non-Binding Semantics

| `binding_mode` | Marketplaces | Compensatable Phase | Pivot Step (Point of No Return) | Retriable Phase |
| :--- | :--- | :--- | :--- | :--- |
| **`binding_instant`** | **Grailed**, **Poshmark**, **Mercari**, **eBay** (auto-pay) | Acquire `api_accept_inflight` reservation (60s TTL) | Marketplace confirms offer accepted & buyer charged | Mark `inventory` `Sold` → delist all other channels → mark competing threads `superseded_by_sale` |
| **`binding_payment_pending`** | **Reverb**, **Discogs**, **eBay** (manual pay) | Acquire `payment_pending` reservation (for example, 48h TTL) → pause other channels | Payment / order confirmed | Mark `Sold` → delist all other channels (or if unpaid/expired: release reservation → resume listings) |
| **`non_binding`** | **Depop**, **FB Marketplace**, **OfferUp**, **Craigslist** | Optional time-boxed `local_pickup` reservation (for example, 2h TTL) for confirmed meetups only | Cash received / checkout paid | Mark `Sold` → delist all other channels (accepting a Depop offer alone is **not** a pivot and does **not** delist!) |

---

## 4. FOSS & Build-vs-Buy Evaluation

- **PostgreSQL (`negotiation` schema):** Stores policies, versioned threads, append-only `offer_events`, and unified `reservations` (`UNIQUE (tenant_id, item_id) WHERE status = 'active'`). Replaces heavy Redis/Kafka/Temporal infrastructure at `<100` items while keeping identical boundaries so a later move to Temporal or OPA needs no schema rewrite.
- **ntfy (Apache 2.0 / GPLv2):** Real-time push alerts for manual-review offers, competing multi-channel offers, and expiring reservations.
- **Optional Local LLM (Ollama — MIT):** Strictly confined to Level 3 chat draft suggestions; never granted autonomous price authority.

---

## 5. Domain Boundaries

| Owns (`negotiation` schema) | Does NOT Own (Delegated) |
| :--- | :--- |
| `negotiation.policies` & pure deterministic band evaluator | Base `floor_price_cents` / `auto_accept_price_cents` (`inventory`) |
| `negotiation.native_rule_sync` (Level 0 desired vs. applied rules) | Channel fee schedules & gross-up formula (`listings`) |
| `negotiation.threads` (OCC `version`) + immutable `negotiation.offer_events` | Raw HTTP/OAuth API calls to eBay/Reverb/Discogs (`channels`) |
| Unified `negotiation.reservations` (1-of-1 lock for API accepts, payment waits, & local pickups) | Cross-channel pause/delist fan-out (`listings`) |
| `negotiation.outbound_offers` (eBay watcher offers, Poshmark 90-day OTL ledger) | Storing marketplace credentials (`channels`) |

---

## 6. Feature Spec Plan (`negotiation/features/`)

| # | Spec File | Status | Focus |
| :--- | :--- | :--- | :--- |
| 01 | [01-negotiation-policy-and-band-model.md](features/01-negotiation-policy-and-band-model.md) | **Implemented** | Multi-tenant `negotiation.policies`, 4 price-decision bands (`auto_accept`, `counter`, `manual_review`, `auto_decline`), counter-step ladder, and `binding_mode` map. |
| 02 | [02-native-rule-pushdown.md](features/02-native-rule-pushdown.md) | **Implemented** | **Level 0:** Pushing fee-adjusted thresholds directly onto native marketplace controls (eBay Best Offer, Discogs `allow_offers`, Mercari Smart Pricing, Etsy Make an Offer). |
| 03 | [03-inbound-offer-lifecycle-and-engine.md](features/03-inbound-offer-lifecycle-and-engine.md) | **Implemented** | **Level 1:** Versioned `threads` (OCC) + append-only `offer_events` ledger, unified `reservations` mutex, Reverb & eBay offer automation, and explicit Saga Pivot handling. |
| 04 | [04-seller-initiated-proactive-offers.md](features/04-seller-initiated-proactive-offers.md) | **Implemented** | Outbound offers to watchers/likers: eBay Sell Negotiation API (`find_eligible_items` / `send_offer`), Reverb offers, and Poshmark 90-day 10%-drop OTL compliance ledger. |
| 05 | [05-assisted-negotiation-and-local-holds.md](features/05-assisted-negotiation-and-local-holds.md) | **Implemented** | **Levels 2 & 3:** Per-channel net-payout decision cards, `ntfy` offer prompts, Depop non-binding protection, and time-boxed `local_pickup` reservations backed by unified `negotiation.reservations`. |
