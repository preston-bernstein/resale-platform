# Feature Spec 01 — Negotiation Policy & Price-Band Model

**Domain:** `negotiation`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL (`negotiation.policies`) + Pure Stateless Policy Evaluator
**Goal:** Turn an item's `inventory` price guardrails + `listings` channel fee profile into deterministic, channel-aware negotiation bands (`auto_accept`, `counter`, `manual_review`, `auto_decline`) with zero hardcoded marketplace hacks.

---

## 1. Policy Resolution Hierarchy (Most Specific Wins)

Tenants shouldn't have to configure negotiation rules on every single item. Policies cascade cleanly:
1. **Item + Channel override** (optional — for example, "firm price on Craigslist for this guitar")
2. **Item default** (derived from `inventory.items` `listing_price_cents`, `auto_accept_price_cents`, `floor_price_cents`, `target_net_floor_cents`)
3. **Tenant + Channel default** (stored in `negotiation.policies`)
4. **Tenant global default** (stored in `negotiation.policies`)

---

## 2. Schema (`negotiation.policies`)

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `tenant_id` | `UUID` | `NOT NULL REFERENCES core.tenants(id)` |
| `scope_type` | `TEXT` | `CHECK (scope_type IN ('tenant_default','channel_default','item_override'))` |
| `channel` | `TEXT` | Nullable for `tenant_default`; required for `channel_default` / `item_override` |
| `item_id` | `UUID` | Nullable except for `item_override`; composite FK `(tenant_id, item_id)` |
| `offers_enabled` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `auto_accept_enabled` | `BOOLEAN` | `NOT NULL DEFAULT false` (opt-in safety default!) |
| `auto_decline_enabled` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `auto_counter_enabled` | `BOOLEAN` | `NOT NULL DEFAULT false` (opt-in for Level 1 APIs like Reverb/eBay) |
| `counter_strategy` | `TEXT` | `CHECK (counter_strategy IN ('midpoint','fixed_step_pct','firm_at_auto_accept','manual'))` |
| `max_counter_rounds` | `INTEGER` | `NOT NULL DEFAULT 2 CHECK (max_counter_rounds BETWEEN 0 AND 5)` |
| `stale_days_floor_relax_bps` | `INTEGER` | Optional: for example, `0` (disabled) or relax counter target slightly after N days listed—never below hard `floor_price_cents` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **RLS:** Enabled on `tenant_id`.

---

## 3. The 4 Deterministic Decision Bands (Fee-Adjusted Per Channel)

Given a channel listing's current `ask_cents` and its fee-adjusted `channel_floor_cents` and `channel_auto_accept_cents` (computed using `listings.channel_fee_profiles` from Domain 2 Feature 02):

```text
Offer Amount ($)
  ▲
  │  >= channel_auto_accept_cents  ──▶  [Band 1: AUTO-ACCEPT] (if auto_accept_enabled & no buyer comment)
  │  ─────────────────────────────
  │  between floor & auto-accept   ──▶  [Band 2: COUNTER / NEGOTIATE] (auto-counter or manual review)
  │  ─────────────────────────────
  │  <  channel_floor_cents        ──▶  [Band 3: AUTO-DECLINE] (or polite firm counter if configured)
  ▼
```

### Guardrails (Never Violated)
1. **Hard floor invariant:** The engine will **never** accept or propose a counter-offer below `channel_floor_cents` (or `target_net_floor_cents` after fees).
2. **Buyer-comment safety (eBay/Reverb quirk):** If a buyer attaches a free-text note (for example, *"Can you include overnight shipping?"* or *"Will you swap pickups?"*), the offer **always escalates to `manual_review`** even if the dollar amount hits `auto_accept`.
3. **Discogs single-round awareness:** On channels that do not support counter-offers (like Discogs), Band 2 automatically maps to `manual_review` (Accept or Decline only) rather than attempting a counter.

---

## 4. Channel Negotiation Capability & Binding Matrix (Reference Contract)

| Channel | Native Level | Supports Counter? | `binding_mode` |
| :--- | :--- | :--- | :--- |
| **eBay** | Level 0 + Level 1 | Yes | `binding_instant` (with auto-pay) / `binding_payment_pending` |
| **Reverb** | Level 1 | Yes | `binding_payment_pending` |
| **Discogs** | Level 0 + Level 2 | **No** (5-day accept/decline) | `binding_payment_pending` |
| **Etsy** | Level 0 + Level 2 | Yes (in dashboard) | `binding_payment_pending` |
| **Grailed** | Level 2 | Yes | `binding_instant` |
| **Poshmark** | Level 2 | Yes | `binding_instant` |
| **Mercari** | Level 0 + Level 2 | Yes | `binding_instant` |
| **Depop** | Level 2 | Yes | **`non_binding`** |
| **FB Marketplace / OfferUp / Craigslist** | Level 3 | Free-text chat | **`non_binding`** |

---

## 5. Acceptance Criteria
- [ ] Pure `evaluateOffer(offer, policy, bounds, channelCapabilities)` function returns one deterministic decision (`accept`, `counter(amount_cents)`, `decline`, `manual_review`) with human-readable rationale.
- [ ] Unit tests verify hard-floor protection, fee-parity adjustment across 0% vs. 20% channels, buyer-comment escalation to `manual_review`, and Discogs no-counter fallback.
- [ ] `negotiation.policies` deploys with multi-tenant composite FKs and RLS.
