# Architecture Decision Records (ADRs)

Lightweight [MADR](https://adr.github.io/madr/)-formatted records capturing the irreversible or load-bearing architectural decisions of **Resale Platform** (Thoughtworks Technology Radar *Adopt* + Prickles `P8` guidance).

| ADR | Title | Status |
|---|---|---|
| [0001](./adr/0001-foss-infrastructure.md) | Adopt PostgreSQL for Storage and Row-Level Security | Accepted |
| [0002](./adr/0002-resale-domains.md) | Build Vertical Resale Domains | Accepted |
| [0003](./adr/0003-s3-client-for-object-storage.md) | Use the AWS SDK S3 Client for Object Storage | Accepted |
| [0004](./adr/0004-nocodb-spreadsheet-ui.md) | Adopt NocoDB as a Disposable UI | Accepted |
| [0005](./adr/0005-fastify-operator-api.md) | Adopt Fastify for the HTTP APIs | Accepted |
| [0006](./adr/0006-react-vite-pwa.md) | Adopt React and Vite for the Operator PWA | Accepted |
| [0007](./adr/0007-ntfy-notifications.md) | Adopt ntfy for Notifications | Accepted |
| [0008](./adr/0008-postgres-job-queue.md) | Keep the Hand-Written Retries, Leases and Saga State | Accepted |
| [0009](./adr/0009-react-frontend-pack-overrides.md) | React Pack Rules Not Adopted in `apps/web` | Superseded by 0019 |
| [0010](./adr/0010-postgresql-force-rls-and-disposable-nocodb.md) | PostgreSQL 18 `FORCE RLS` & Disposable NocoDB UI Skin | Accepted |
| [0011](./adr/0011-1-of-1-saga-reservation-mutex-and-delist-fanout.md) | 1-of-1 Saga Reservation Mutex & Preemptive Delist Fan-Out | Accepted |
| [0012](./adr/0012-isolated-public-webhook-ingestor.md) | Isolated Public Webhook Ingestor Role & Container | Accepted |
| [0013](./adr/0013-postgres-sync-queue-vs-external-broker.md) | PostgreSQL `SKIP LOCKED` Sync Queue over External Brokers | Accepted |
| [0014](./adr/0014-integer-cents-decimal-js-and-three-tier-hoisting.md) | Integer Cents + `decimal.js` & Three-Tier Code Hoisting | Accepted |
| [0015](./adr/0015-functional-core-layering-and-domain-errors.md) | Functional Core / Imperative Shell Layering & Typed `DomainError` Hierarchy | Accepted |
| [0016](./adr/0016-subpath-boundaries-and-docs-as-code.md) | Native `#subpath` Boundaries & Docs-as-Code Living Artifacts | Accepted |
| [0017](./adr/0017-companion-pwa-and-signed-ntfy-actions.md) | Companion Operator PWA & HMAC-Signed `ntfy` Quick-Actions | Accepted |
| [0018](./adr/0018-postgresql-17-and-own-backup-image.md) | PostgreSQL 17 Everywhere & Our Own Backup Image | Accepted |
| [0019](./adr/0019-react-feature-folders.md) | Feature Folders in `web/` | Accepted |
| [0020](./adr/0020-facebook-marketplace-automation-and-local-chat-guardrails.md) | Facebook Marketplace Automation and Guarded Local Chat | Accepted |

## Adding a New ADR

1. Copy the structure of any existing ADR to `docs/architecture/adr/NNNN-short-kebab-title.md`.
2. Give it front matter: `id`, `status`, `tool`, `reason`, `sources` and `recheck`.
3. Record **Context**, **Decision**, **Alternatives Considered**, **Consequences**, and **Enforcement / Verification**.
4. Update the index table above **in the same PR** as the architectural change.
