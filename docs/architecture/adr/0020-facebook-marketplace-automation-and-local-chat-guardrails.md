---
id: "0020"
status: accepted
tool: Facebook Marketplace automation and guarded local chat replies
reason: Sellers need Facebook Marketplace listings and buyer replies to stay in sync without handing price limits to a chat bot.
custom_reason: Meta has no open Marketplace seller API, so the only path is the signed-in web UI through the stealth sidecar, with deterministic reply rules owned by our negotiation domain.
sources:
  - https://about.fb.com/news/2026/03/facebook-marketplace-ai-tools/
  - https://www.messenger.com/help/347147066002616
recheck: 2027-06-01
---
# 0020: Facebook Marketplace Automation and Guarded Local Chat

## Context

Facebook Marketplace has no open seller API. Meta AI can draft a listing from photos and answer common buyer questions for free inside the app, but those replies do not know our item floor, auto-accept threshold or 1-of-1 reservation rules.

## Decision

Facebook Marketplace is an opt-in `automated` channel behind the existing consent, pacing, circuit-breaker and dry-run gates. The create recipe triggers Meta's free "Create listing details" draft when it is offered, then overwrites title, price and description with canonical resale-platform values so every channel stays in sync.

The inbox sync reads Marketplace GraphQL responses through the sidecar and stores new inbound messages in `channels.facebook_inbox_messages`. Pure code in `domains/negotiation/src/core/localChatPolicy.ts` decides every reply: accept at `auto_accept_price_cents`, one counter inside the floor-to-ask band, decline below floor, or answer a fixed question template. Links, phone numbers, emails, off-platform payment, shipping offers, ambiguous amounts and unmatched listings go to `needs_review` with no send. Accepted offers create the existing 1-of-1 `local_pickup` reservation and negotiation thread.

## Alternatives

- **Use only Meta AI auto-replies:** they may answer questions but do not respect our floor, counter rounds or reservation mutex.
- **Use only assisted copy-packs:** safe, but does not meet the requirement to list and respond from the platform.
- **Manual chat scraping without storage:** repeats replies and has no audit trail; the inbox table gives idempotency by external message id.

## Cost

The sidecar runs one extra signed-in browser profile per tenant and channel. The recipe selectors and GraphQL inbox shape are unverified until a real account runs them, and the pacing cap is conservative (`10` actions per `24h` shared by listing and reply actions).

## Enforcement

`domains/channels/test/facebookInbox.integration.test.ts`, `apps/worker/test/facebookInboxSync.integration.test.ts`, `domains/negotiation/src/core/localChatPolicy.test.ts` and `apps/worker/test/automationSync.integration.test.ts` cover the gates, offer bands, reservation sync and dry-run safety. The sidecar-client tests require challenge solving and network capture support.
