---
id: "0012"
status: accepted
tool: Fastify webhook ingress
reason: The public webhook endpoint must not reach credentials or inventory.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
recheck: 2027-06-01
---
# 0012: Isolated Public Webhook Ingestor Role & Container

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Platform Architecture

## Context

Marketplaces (eBay, Reverb) deliver real-time sale and offer notifications over public HTTPS webhooks. Exposing our main `worker` container or `resale_app` database credentials to the public internet would place OAuth refresh tokens, envelope-encryption KEKs, inventory data, and operator APIs behind a single internet-facing attack surface.

## Decision

1. **Separate Internet-Facing Process & Container (`apps/webhook-ingress` / `docker/Dockerfile.webhook-ingress`):**
   - Exposed strictly via Cloudflare Tunnel / Tailscale Funnel on its own port (`8082`).
   - Does **not** mount `/run/secrets/master_key` and has **zero** outbound marketplace API credentials.
2. **Dedicated Least-Privilege PostgreSQL Role (`webhook_ingestor`):**
   - Can **only** invoke narrow `SECURITY DEFINER` intake/lookup functions (`channels.lookup_webhook_secret`, `channels.ingest_verified_webhook`) and has **zero** `SELECT`/`INSERT`/`UPDATE`/`DELETE` privileges on `inventory.*`, `negotiation.*`, `listings.*`, or `channels.connections`.
3. **Cryptographic Verification Before Persistence:**
   - Every inbound webhook verifies provider signatures (eBay ECDSA / Reverb HMAC-SHA256) and timestamp replay windows before inserting a deduplicated event into `channels.webhook_events` and returning `202 Accepted`.
   - The private `worker` container drains verified webhook events asynchronously under `resale_worker_dispatcher` + `resale_app` tenant transactions.

## Alternatives Considered

- **Single monolith HTTP server hosting both webhooks and operator API:** Violates least privilege; a vulnerability in webhook parsing could read `/run/secrets/master_key` or call internal operator routes.
- **Serverless cloud webhook relay (Cloudflare Worker -> Queue):** Adds cloud vendor dependency and external state outside our self-hosted PostgreSQL source of truth.

## Consequences

- **Positive:** Compromise of the public webhook container cannot read OAuth tokens, KEKs, inventory, pricing floors, or negotiation policies.
- **Negative:** Requires maintaining a second small Docker target (`Dockerfile.webhook-ingress`) and `SECURITY DEFINER` intake SQL functions.

## Enforcement / Verification

- Least-privilege `webhook_ingestor` verification, signature tampering rejection, replay protection, and deduplication tested in `domains/channels/test/channels.test.ts` and `apps/worker/test/runtime.test.ts`.
- `docker-compose.yml` isolates `secrets: [master_key]` strictly to `worker`.
