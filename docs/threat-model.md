---
reviewed: 2026-12-30
---

# Threat model

This covers the worker, the webhook ingress, the operator app and the database in `docker-compose.yml`.

## Assets

- Marketplace OAuth tokens, encrypted in PostgreSQL, and the master key file that unlocks them.
- Inventory, price floors and negotiation rules for each tenant.
- The operator API, which can sell, hold and price items.

## Entry points / trust boundaries

- E1 Marketplace webhooks from the internet, on the `webhook-ingress` container.
- E2 The operator API and web app, published on the loopback address behind a reverse proxy.
- E3 Signed quick actions in push messages, sent to `POST /api/actions`.
- E4 Photo uploads to the worker.
- E5 Pull requests and dependency updates to this public repo.

## Threats

- T1 (E1, spoofing) A forged or replayed webhook creates a false sale.
- T2 (E1, elevation) A break-in to the ingress container reaches tokens or inventory.
- T3 (E2, information disclosure) One tenant reads the rows of another tenant.
- T4 (E3, spoofing) Someone reuses or changes a signed action from a push message.
- T5 (E4, information disclosure) A photo publishes the location where it was taken.
- T6 (E5, tampering) A bad dependency or pull request runs code in CI or in an image.

## Mitigations

- T1 mitigated: `domains/channels` checks each signature and the replay window before it stores an event.
- T2 mitigated: the container has no master key and uses the `webhook_ingestor` role. See `docs/architecture/adr/0012-isolated-public-webhook-ingestor.md`.
- T3 mitigated: every tenant table forces row-level security. `scripts/smokeCompose.sh` fails when one does not.
- T4 mitigated: each token expires and works once. `shared/src/generic/security/actionToken.test.ts` covers expiry and tampering; `apps/worker/test/actionRoutes.integration.test.ts` replays a used token and expects a 409.
- T5 mitigated: the server strips EXIF and GPS data from each photo in `shared/src/generic/images/imageStorage.ts`.
- T6 mitigated: `.github/workflows/ci.yml` pins actions by commit and scans dependencies, and `.github/CODEOWNERS` names the owner.
