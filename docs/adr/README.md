# Architecture Decision Records (ADRs)

Lightweight [MADR](https://adr.github.io/madr/)-formatted records capturing the irreversible or load-bearing architectural decisions of **Resale Platform** (Thoughtworks Technology Radar *Adopt* + Prickles `P8` guidance).

| ADR | Title | Status |
|---|---|---|
| [0001](./0001-postgresql-force-rls-and-disposable-nocodb.md) | PostgreSQL 16 `FORCE RLS` & Disposable NocoDB UI Skin | Accepted |
| [0002](./0002-1-of-1-saga-reservation-mutex-and-delist-fanout.md) | 1-of-1 Saga Reservation Mutex & Preemptive Delist Fan-Out | Accepted |
| [0003](./0003-isolated-public-webhook-ingestor.md) | Isolated Public Webhook Ingestor Role & Container | Accepted |
| [0004](./0004-postgres-sync-queue-vs-external-broker.md) | PostgreSQL `SKIP LOCKED` Sync Queue over External Brokers | Accepted |
| [0005](./0005-integer-cents-decimal-js-and-three-tier-hoisting.md) | Integer Cents + `decimal.js` & Three-Tier Code Hoisting | Accepted |
| [0006](./0006-functional-core-layering-and-domain-errors.md) | Functional Core / Imperative Shell Layering & Typed `DomainError` Hierarchy | Accepted |
| [0007](./0007-subpath-boundaries-and-docs-as-code.md) | Native `#subpath` Boundaries & Docs-as-Code Living Artifacts | Accepted |
| [0008](./0008-companion-pwa-and-signed-ntfy-actions.md) | Companion Operator PWA & HMAC-Signed `ntfy` Quick-Actions | Accepted |

## Adding a New ADR

1. Copy the structure of any existing ADR to `docs/adr/NNNN-short-kebab-title.md`.
2. Record **Context**, **Decision**, **Alternatives Considered**, **Consequences**, and **Enforcement / Verification**.
3. Update the index table above **in the same PR** as the architectural change (Prickles `P8`).
