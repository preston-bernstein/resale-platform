# Changelog

All notable changes to **Resale Platform** are documented in this file. Releases are managed via [release-please](release-please-config.json) using Conventional Commits.

## [1.0.0] - 2026-12-01

### Added

- **Inventory Domain (`domains/inventory/`):** Multi-tenant PostgreSQL 16+ schema (`core` + `inventory`) with `FORCE RLS`, 6 category satellites, EXIF-stripped image storage, intake helpers, legacy SQLite migrator, and disposable NocoDB UI skin.
- **Listings Domain (`domains/listings/`):** Category/fee-parity translation, `SKIP LOCKED` priority queue with visibility leases, atomic 1-of-1 delist fan-out + `sale_conflicts` guard, hybrid drift reconciliation, and assisted `manual_tasks` + **ntfy** alerts.
- **Negotiation Domain (`domains/negotiation/`):** 4-level service-native delegation ladder, deterministic 4-band policy engine, 1-of-1 `reservations` mutex, versioned `threads` (OCC) + immutable `offer_events`, and Saga Pivot + compensation.
- **Channels Domain (`domains/channels/`):** Hexagonal ACL adapters across Tier 1/2/Local marketplaces, 4-tier OAuth2 refresh defense + AEAD envelope encryption, isolated `webhook_ingestor`, explicit consent gates, persistent pacing, and circuit breakers.
- **Runtime, Architecture & Quality Harness:** Fastify operator API (`apps/worker`), isolated `apps/webhook-ingress`, migration & doctor CLIs, Docker Compose + automated Postgres backups, ADRs 0001–0007, 10-gate `npm run check` (including Vale, Lychee, Knip `--production`, `jscpd`, TypeDoc, Spectral, and 7 Architecture Fitness Laws), V8 coverage gates, and Stryker mutation testing.
