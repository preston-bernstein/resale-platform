# Feature Spec 07 — Tier 2 Fashion & General Marketplaces (Poshmark, Mercari, Depop, Grailed)

**Domain:** `channels`
**Status:** Implemented (Design Spec — live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Tier / Mode:** Tier 2 — **`assisted` default** (zero ban risk, native app) | **opt-in `automated`** (Playwright behind consent and pacing gates)

---

## 1. Why Unified Spec + Per-Channel Capability Profiles
Poshmark, Mercari, Depop, and Grailed *(plus optional Swappa for electronics & Vinted)* share the same core reality: **none provide a free open public seller/offer API**. Every one of them runs cleanly in **`assisted` mode by default** (using each service's native mobile/web app + Feature 05 copy-packs & urgent `ntfy` delist alerts), while letting a tenant opt into **`automated` Playwright listing/delist** strictly behind Feature 01's explicit consent gate & persistent pacing ledger.

---

## 2. Per-Service Native Negotiation & Compliance Profiles

| Channel | Categories | `binding_mode` | Native Negotiation Mechanics ("Closest to Service") | Mandatory Compliance / Pacing Guardrails |
| :--- | :--- | :--- | :--- | :--- |
| **Poshmark** | `clothing`, accessories | **`binding_instant`** | Native **Offer to Likers (OTL)** & **Price Drop**; tracked via `negotiation.outbound_offers` enforcing **>= 10% below 90-day lowest OTL** + shipping discount | **60-day relist cooldown** after delist; **3,500 shares / 24h** hard cap persisted in `channels.pacing_events` |
| **Mercari** | Multi-category | **`binding_instant`** | **Level 0 Native Smart Pricing** floor (`channel_floor_cents` pushed via copy-pack/assisted hint) + native Offers to Likers | Conservative action pacing window persisted in `channels.pacing_events` if `automated` |
| **Depop** | `clothing`, vintage | **`non_binding`** ⚠️ | Native Make Offer (14-day window) — **non-binding until checkout!** Accepted offers NEVER create a reservation or delist other channels | Explicit `NON-BINDING` warning on every Decision Card; conservative pacing window if `automated` |
| **Grailed** | `clothing` (menswear/designer) | **`binding_instant`** | Strict **Binding Offers** (accepting charges buyer instantly → crosses Saga Pivot immediately!) + 10% price-drop visibility bumps | Conservative pacing window if `automated` |
| **Swappa** *(Optional)* | `electronics` only | `binding_payment_pending` | Direct comment-based price negotiation; strict IMEI/verification photo rules | `UnsupportedCategoryError` for non-electronics |

---

## 3. Execution Mode Switch (Zero Schema Impact)
Switching any of these channels between `assisted` and `automated` is a single column toggle on `channels.connections.execution_mode` (requiring a valid row in `channels.automation_consents` before enabling `automated`):
- **`assisted` (Recommended Default):** `listings` generates copy-packs (`translateForChannel`) + urgent `ntfy` delist tasks; `negotiation` provides fee-adjusted Decision Cards (20% Poshmark, ~10% Mercari/Depop/Grailed) and Poshmark's 90-day OTL math.
- **`automated` (Opt-in):** Delegates `ListingPort` (`create`, `update`, `pause`/`Not For Sale`, `delist`) to Playwright connectors with `dry-run` safety when uncredentialed and strict `channels.pacing_events` enforcement. Negotiation stays native in the app! Section 5 describes how these connectors drive the stealth sidecar.

---

## 4. Sidecar-Backed `automated` Mode

**Status:** Implemented for Poshmark, Mercari, Depop, and Grailed. **The recipe selectors have not been verified against the live sites or a signed-in account.** Each recipe says so in its `verification` field. Expect to correct selectors the first time a real account runs them.

### 4.1 Shape

One engine, four recipes. A recipe is data: URLs, selectors, step lists, bot-wall markers and a per-channel action cap (`core/recipe<Channel>.ts`). The engine plans a recipe into steps (`core/automationPlanner.ts`, pure), then runs them through the `stealth-sidecar` HTTP service (`adapters/automated*.ts`, `adapters/sidecar*.ts`):

1. A typed sidecar client (`adapters/sidecarClient.ts`) opens a browser context, opens a page, drives `navigate`, `fill`, `click` and `upload`, and always closes the context, even when a step throws. HTTP failures map to the adapter errors: `401` to `ConnectorNotConfiguredError`, `429` to `ConnectorRateLimitedError`, and timeouts, rejections, 5xx and network errors to `ConnectorPlatformError` (`SIDECAR_TIMEOUT`, `SIDECAR_REJECTED`, `SIDECAR_ERROR`, `SIDECAR_UNAVAILABLE`).
2. `createAutomatedListingPort` implements `ListingPort`: `createListing`, `updateListing` (price flow and details flow), `pauseListing`/`resumeListing` (Poshmark and Mercari only, matching `supportsPause`), `delist`, and `getRemoteState` (reads the public listing page). A missing recipe step throws `ConnectorUnsupportedOperationError`.
3. The sidecar needs a new file-upload route (`POST /v1/pages/{id}/upload`, in scraper-commons) to attach photos.

Configuration comes from env only: `STEALTH_SIDECAR_URL`, optional `STEALTH_SIDECAR_TOKEN`, `STEALTH_PROFILE_ROOT` (default `/data/profiles`, a path on the sidecar host), and `AUTOMATION_DRY_RUN` (default `true`).

### 4.2 Gates, in order

| Gate | Behavior |
| :--- | :--- |
| Consent | The connection must be `active`, set to `automated`, and hold a live row in `channels.automation_consents`. Assisted mode never reaches the sidecar. Failure: `ConnectorGatingError('missing_consent')`. |
| Circuit breaker | An open circuit throws `ConnectorGatingError('circuit_open')`. A live run that fails with a platform or sidecar error counts toward the five-failure trip. |
| Dry run | A run is live only when a verified session exists **and** `AUTOMATION_DRY_RUN=false`. With the flag on, the engine runs every step except the one marked `submit`. With no verified session it only opens pages and plans the rest, whatever the flag says. Each step is reported as `done`, `planned`, `skipped_submit`, `skipped_no_session` or `failed`. |
| Pacing | Live runs only: a per-channel action cap in `channels.pacing_events` (`tier2_action`), plus Poshmark's 60-day relist cooldown. Dry runs record no pacing event. |

Reports hold step ids, selectors, status codes, whether a bot wall or challenge marker showed, and the host and path of each page. They never hold page content, query strings, or credential values (`<redacted>`).

### 4.3 Sessions and login

Each tenant and marketplace gets one persistent browser profile on the sidecar (`<profile root>/<tenant>/<channel>`, plus a stable fingerprint namespace), so a signed-in session survives between runs. Runs on one profile are serialized, because a browser profile can open only once.

The operator saves a marketplace login once (`PUT /api/channels/:channel/automation/login`). It is encrypted with the master key into `channels.credentials` (`session_cookie`) and never returned or logged. `POST .../automation/login` signs in through the sidecar. When the page shows a signed-in marker, the session counts as verified. A captcha or two-factor prompt is reported as `challenge` and the session stays unverified. **There is no human-in-the-loop path for a challenge yet.**

### 4.4 Operator API

| Route | Needs consent | What it does |
| :--- | :--- | :--- |
| `GET /api/channels` | no | Lists `executionModes` and an `automation` block: recipe status, sidecar configured, dry-run flag, and whether `automated` is selectable (only with consent). |
| `PUT /api/channels/:channel/automation/login` | no | Stores the encrypted login. |
| `POST /api/channels/:channel/automation/login` | yes | Signs in. Stops before the sign-in click under dry run. |
| `POST /api/channels/:channel/automation/dry-run` | yes | Runs the create recipe for a posted listing and never clicks submit. |
| `POST /api/channels/:channel/automation/probe` | no | Opens the public home and sell pages through the sidecar and reports each status code and any bot-wall marker. It touches no account, so it needs no consent. |

Nothing in the worker calls the live path yet: the listings sync loop does not drive `ListingPort` today. The live path is exercised by tests with a fake sidecar.

---

## 5. Acceptance Criteria
- [ ] All 4 core platforms (+ optional Swappa) export accurate `capabilities` descriptors (`bindingMode`, `supportedCategories`, `negotiationLevel`, fee profiles).
- [ ] `assisted` mode requires zero stored passwords/cookies and delivers ready-to-paste copy-packs + urgent `ntfy` delist links.
- [ ] Enabling `automated` mode without an active consent record fails hard with `ConnectorGatingError('missing_consent')`.
- [ ] Poshmark's 60-day relist cooldown and 3,500/24h share cap persist in PostgreSQL `channels.pacing_events` across restarts.
- [ ] Automated mode runs through recipes (data) and one engine, drives the sidecar through a typed client, and closes every context it opens.
- [ ] A run with no verified session, or with `AUTOMATION_DRY_RUN` on, never runs a `submit` step and records what it would have done.
- [ ] Recipe selectors are marked unverified until someone runs them against a live account.
- [ ] Depop offers strictly enforce `binding_mode = 'non_binding'` and never trigger premature delists.
