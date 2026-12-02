# Resale Platform

[![CI — One Gate](https://img.shields.io/badge/CI-One_Gate-brightgreen)](.github/workflows/ci.yml)
[![CodeQL](https://img.shields.io/badge/Security-CodeQL_%2B_Trivy-blue)](.github/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node 24+](https://img.shields.io/badge/Node-%3E%3D24-339933?logo=node.js&logoColor=white)](.node-version)
[![PostgreSQL 16+](https://img.shields.io/badge/PostgreSQL-16%2B_FORCE_RLS-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)

Multi-tenant, **FOSS-first**, **service-native** resale inventory, cross-marketplace listing sync, and negotiation engine for `<100` active **1-of-1 unique items** on an always-on homelab.

[Why](#why-resale-platform) · [Architecture](#how-it-works) · [Marketplaces](#supported-marketplaces) · [Self-Host](#self-host-quickstart-docker-compose) · [Develop](#developing--quality-gates) · [Community](#community-security--license)

## Why Resale Platform?

- **Stop double-selling 1-of-1 items:** Atomic PostgreSQL `reservations` mutex, priority-1 delist fan-out, `sale_conflicts` guard, and anti-entropy drift reconciliation.
- **Own your data with zero SaaS lock-in:** Canonical PostgreSQL 16+ schemas with `FORCE ROW LEVEL SECURITY` and **NocoDB (AGPLv3)** mounted as a disposable UI skin ([ADR-0001](docs/adr/0001-postgresql-force-rls-and-disposable-nocodb.md)).
- **Negotiate closest to each marketplace:** Push native auto-rules first, official offer APIs second, and **ntfy** assisted decision cards for manual platforms — never below your net floor.
- **Non-goals:** Built for solo/small homelab resellers (`<100` active unique items), not high-SKU warehouse ERPs or multi-quantity dropshipping.

## How It Works

```mermaid
flowchart LR
  UI["NocoDB UI (Disposable)"] -->|tenant FORCE RLS| PG[("PostgreSQL 16+")]
  W["Worker + Operator API"] -->|SKIP LOCKED + Outbox| PG
  W -->|ACL Adapters + OAuth| MKT["11+ Marketplaces"]
  MKT -->|Signed Webhooks| WH["Isolated Webhook Ingress"]
  WH -->|INSERT-only| PG
  W -->|Urgent Alerts| NTFY["ntfy"]
```

- **4 Vertical Domains (`domains/*`):** [inventory](domains/inventory/SPEC.md) · [listings](domains/listings/SPEC.md) · [negotiation](domains/negotiation/SPEC.md) · [channels](domains/channels/SPEC.md)
- **Living Docs (generated from code):** [Architecture Graph](docs/architecture/dependency-graph.md) · [Public API](docs/api/README.md) · [OpenAPI Contract](docs/openapi/operator-api.json) · [Architecture](ARCHITECTURE.md) · [Observability](docs/observability.md) · [ADRs](docs/adr/README.md)

## Supported Marketplaces

| Integration Mode | Marketplaces | Capabilities |
| :--- | :--- | :--- |
| **Official APIs (Tier 1)** | eBay, Reverb, Discogs, Etsy | OAuth2 + envelope crypto, listing CRUD, webhook/order sync, native offer rules & APIs |
| **Assisted & Native Rules (Tier 2)** | Poshmark, Mercari, Depop, Grailed, Swappa, Vinted | Fee-parity translation, compliance pacing, `manual_tasks` + **ntfy** alerts, opt-in consent gates |
| **Local Pickup** | Facebook Marketplace, OfferUp, Craigslist | Structured listing copy, atomic local-hold reservations, instant cross-channel pause |

## Self-Host Quickstart (Docker Compose)

**Prerequisites:** Docker Engine + Docker Compose v2 (plus Tailscale / Cloudflare Tunnel for remote access).

```bash
cp .env.example .env                                                    # Set strong DB & NocoDB passwords
mkdir -p secrets && openssl rand -hex 32 > secrets/master_key.hex && chmod 600 secrets/master_key.hex
docker compose up -d
curl -fsS http://127.0.0.1:8081/healthz                                 # Verify worker & DB readiness
```

- **NocoDB UI** (`http://127.0.0.1:8080`, LAN/Tailscale): bulk inventory CRUD via `nocodb_tenant_<slug>` ([NocoDB Setup Guide](docs/nocodb-setup.md)).
- **Companion Operator PWA** (`http://127.0.0.1:8083`, LAN/Tailscale): mobile intake, EXIF-stripped photos, offer decision cards, Tier-2 Copy Kits, and OAuth ([ADR-0008](docs/adr/0008-companion-pwa-and-signed-ntfy-actions.md)).
- **Operator Action API** (`http://127.0.0.1:8081`, LAN/Tailscale): `/api/*`, HMAC-signed 1-tap `POST /api/actions`, `/metrics`, and `/openapi.json` ([Reverse Proxy Templates](deploy/reverse-proxy/Caddyfile.example)).
- **Public Webhook Ingress** (`http://127.0.0.1:8082`, Tunnel/Funnel): isolated read-only container with zero access to `master_key`.
- **ntfy Alerts** (`NTFY_URL` in `.env`, or add `--profile local-ntfy` for local `:8090`) & **Automated Backups** (`./backups`, isolated from `secrets/master_key.hex`).

<details>
<summary>Migrating an existing resale-inventory SQLite database</summary>

```bash
MIGRATOR_DATABASE_URL="postgres://resale_migrator:...@127.0.0.1:5432/resale" \
LEGACY_PHOTOS_DIR="/path/to/resale-inventory/data/photos" \
TARGET_MEDIA_DIR="/path/to/media" \
npm run migrate:legacy -- /path/to/resale-inventory/data/inventory.db
```

Reads legacy SQLite in `readOnly: true` mode, preserves UUIDs and `price_history`, strips EXIF/GPS metadata from copied photos, and is idempotent.

</details>

## Developing & Quality Gates

**Prerequisites:** Node 24+ (`.node-version`), plus optional `gitleaks`, `vale`, and `lychee` on `PATH`.

```bash
npm install
npm run doctor           # Preflight Node, hooks, CLI tools & local secrets check
npm run check            # All 10 gates: Biome, ESLint, tsc, depcruise, Knip (incl. --production),
                         #   jscpd 0%, Squawk SQL, docs:check (Mermaid/TypeDoc/Spectral/MD/Vale/Lychee),
                         #   Vitest (PGlite + 4-mode RLS + 7 Fitness Laws), and build
npm run docs:generate    # Regenerate Mermaid arch graph, TypeDoc API docs, and OpenAPI contract
npm run test:coverage    # Enforced V8 coverage gate (90% lines/stmts, 95% functions, 75% branches)
npm run mutate           # Stryker mutation testing (breaks below 90%)
```

## Community, Security & License

- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md) (Trunk-Based Development, *Tidy First?*, ADRs) · [AGENTS.md](AGENTS.md) (AI agent routing)
- **Code of Conduct:** [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- **Security Policy:** [SECURITY.md](SECURITY.md) (private disclosure, threat boundaries, key rotation)
- **Changelog & License:** [CHANGELOG.md](CHANGELOG.md) · [MIT](LICENSE)
