# Facebook Marketplace Setup

This runbook turns on the opt-in Facebook Marketplace automation for one tenant.

## Before you start

1. Set `STEALTH_SIDECAR_URL` (and optional `STEALTH_SIDECAR_TOKEN`) on the worker. Keep `AUTOMATION_DRY_RUN=true` until the dry run looks clean.
2. Keep `STEALTH_PROFILE_ROOT` on the sidecar host. It stores one persistent signed-in browser profile per tenant and channel.
3. Check the sidecar probe first. `POST /api/channels/fb_marketplace/automation/probe` needs no consent and touches no account.

## Turn it on

1. Grant consent: `POST /api/channels/fb_marketplace/consent` with `{"enabled": true}`. This sets the connection to `automated` and records the consent row.
2. Store the login encrypted: `PUT /api/channels/fb_marketplace/automation/login` with `{"username": "...", "password": "..."}`.
3. Sign in once: `POST /api/channels/fb_marketplace/automation/login`. The session stays verified only when the sidecar sees a signed-in Marketplace page. A captcha or two-factor prompt reports `challenge: true` and leaves the session unverified.
4. Run the dry run: `POST /api/channels/fb_marketplace/automation/dry-run` with an item payload. Read the step report before flipping `AUTOMATION_DRY_RUN=false` on the worker.
5. Cross-list an item to `fb_marketplace`. Because the connection is active, `automated` and consented, cross-listing queues a `publish` sync job instead of a manual task. The worker executes it on the next tick.

## Inbox replies

`POST /api/channels/fb_marketplace/automation/inbox/sync` reads the signed-in Marketplace inbox through the sidecar, stores new buyer messages and sends deterministic replies inside the item bounds. Re-run it on a schedule or from the operator API.

- Replies accept at `auto_accept_price_cents`, counter once between floor and ask, decline below floor, and answer availability, pickup, condition and shipping questions without sharing a private address.
- Risky messages, links, phone numbers, emails, off-platform payment, shipping offers, ambiguous amounts and unmatched listing ids are marked `needs_review` and never sent.
- Every reply shares the 10-per-24h channel cap with listing actions. An accepted offer creates the normal 1-of-1 local pickup reservation and pauses other channels.
- The inbox selectors and GraphQL shape are unverified until a real signed-in account runs them. Start in dry run and check the captured message count before live sends.

## Meta AI features used for free

- **Marketplace listing draft:** the create recipe clicks "Create listing details" when Facebook shows it, lets Meta draft the listing from the photos, then writes the canonical title, price and description from resale-platform over it.
- **Meta AI auto-replies:** you can leave Marketplace's own AI auto-replies on for common buyer questions. The inbox sync reads the newest message per thread, so when Meta has already answered the latest inbound message the platform skips it.
- **Seller app and Meta Business Agent:** the standalone Seller app and Meta Business Agent can also be enabled on the account. They are optional. Our deterministic responder stays the source of truth for prices, counters and reservations.
