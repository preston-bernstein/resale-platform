# Feature Spec 07 — Tier 2 Fashion & General Marketplaces (Poshmark, Mercari, Depop, Grailed)

**Domain:** `channels`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 2 — **`assisted` default** (zero ban risk, native app) | **opt-in `automated`** (Playwright harvested from `resale-inventory`)
**Harvested From:** `resale-inventory/lib/connectors/{poshmark,mercari,depop,grailed,swappa,vinted}.ts` & migration `010_poshmark_pacing.sql`

---

## 1. Why Unified Spec + Per-Channel Capability Profiles
Poshmark, Mercari, Depop, and Grailed *(plus optional Swappa for electronics & Vinted)* share the same core reality: **none provide a free open public seller/offer API**. Every one of them runs cleanly in **`assisted` mode by default** (using each service's native mobile/web app + Feature 05 copy-packs & urgent `ntfy` delist alerts), while letting a tenant opt into **`automated` Playwright listing/delist** strictly behind Feature 01's explicit consent gate & persistent pacing ledger.

---

## 2. Per-Service Native Negotiation & Compliance Profiles

| Channel | Categories | `binding_mode` | Native Negotiation Mechanics ("Closest to Service") | Mandatory Compliance / Pacing Guardrails |
| :--- | :--- | :--- | :--- | :--- |
| **Poshmark** | `clothing`, accessories | **`binding_instant`** | Native **Offer to Likers (OTL)** & **Price Drop**; tracked via `negotiation.outbound_offers` enforcing **>= 10% below 90-day lowest OTL** + shipping discount | **60-day relist cooldown** after delist; **3,500 shares / 24h** hard cap persisted in `channels.pacing_events` (harvested from `010_poshmark_pacing.sql`) |
| **Mercari** | Multi-category | **`binding_instant`** | **Level 0 Native Smart Pricing** floor (`channel_floor_cents` pushed via copy-pack/assisted hint) + native Offers to Likers | Conservative action pacing window persisted in `channels.pacing_events` if `automated` |
| **Depop** | `clothing`, vintage | **`non_binding`** ⚠️ | Native Make Offer (14-day window) — **non-binding until checkout!** Accepted offers NEVER create a reservation or delist other channels | Explicit `NON-BINDING` warning on every Decision Card; conservative pacing window if `automated` |
| **Grailed** | `clothing` (menswear/designer) | **`binding_instant`** | Strict **Binding Offers** (accepting charges buyer instantly → crosses Saga Pivot immediately!) + 10% price-drop visibility bumps | Conservative pacing window if `automated` |
| **Swappa** *(Optional)* | `electronics` only | `binding_payment_pending` | Direct comment-based price negotiation; strict IMEI/verification photo rules | `UnsupportedCategoryError` for non-electronics |

---

## 3. Execution Mode Switch (Zero Schema Impact)
Switching any of these channels between `assisted` and `automated` is a single column toggle on `channels.connections.execution_mode` (requiring a valid row in `channels.automation_consents` before enabling `automated`):
- **`assisted` (Recommended Default):** `listings` generates copy-packs (`translateForChannel`) + urgent `ntfy` delist tasks; `negotiation` provides fee-adjusted Decision Cards (20% Poshmark, ~10% Mercari/Depop/Grailed) and Poshmark's 90-day OTL math.
- **`automated` (Opt-in):** Delegates `ListingPort` (`create`, `update`, `pause`/`Not For Sale`, `delist`) to Playwright connectors harvested from `resale-inventory` with `dry-run` safety when uncredentialed and strict `channels.pacing_events` enforcement. Negotiation stays native in the app!

---

## 4. Acceptance Criteria
- [ ] All 4 core platforms (+ optional Swappa) export accurate `capabilities` descriptors (`bindingMode`, `supportedCategories`, `negotiationLevel`, fee profiles).
- [ ] `assisted` mode requires zero stored passwords/cookies and delivers ready-to-paste copy-packs + urgent `ntfy` delist links.
- [ ] Enabling `automated` mode without an active consent record fails hard with `ConnectorGatingError('missing_consent')`.
- [ ] Poshmark's 60-day relist cooldown and 3,500/24h share cap persist in PostgreSQL `channels.pacing_events` across restarts.
- [ ] Depop offers strictly enforce `binding_mode = 'non_binding'` and never trigger premature delists.
