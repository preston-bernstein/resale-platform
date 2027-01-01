---
id: "0014"
status: accepted
tool: decimal.js
reason: Integer cents and decimal math prevent float drift, and three tiers keep shared code clean.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
recheck: 2027-06-01
---
# 0014: Integer Cents + `decimal.js` & Three-Tier Code Hoisting

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Platform Architecture

## Context

Two chronic failure modes plague resale and modular-monolith TypeScript codebases:
1. **IEEE-754 floating-point drift** in currency conversions and fee math (for example, `1.005 * 100 === 100.49999999999999`, causing off-by-one-cent floor violations or net-parity rounding errors across 15 marketplace fee schedules).
2. **Architectural erosion ("big ball of mud")** where shared utilities silently pull in domain rules, domains reach across into each other's internals, and HTTP handlers embed raw SQL.

## Decision

1. **Money & Nominal Domain Types:**
   - All persisted and in-memory monetary values are **non-negative integer cents** (`INTEGER` in PostgreSQL, `Cents` branded type in TypeScript) and fee percentages are **integer basis points** (`BasisPoints`, `0..10000`).
   - All decimal parsing, formatting, fee rounding (`ROUND_HALF_UP`), and net-parity ceiling division (`ROUND_CEIL`) use **`decimal.js`** (`shared/src/generic/money/money.ts`). Raw JS float multiplication for currency is forbidden.
   - Generic nominal brand helpers live in `shared/src/generic/brand.ts`; resale IDs (`TenantId`, `ItemId`, `ChannelListingId`, `ConnectionId`, `ReservationId`) and quantities (`Cents`, `BasisPoints`) live in `shared/src/product/coreTypes.ts`.
2. **Domain-First Modular Monolith + Three-Tier Hoisting (Prickles `A1`–`A6`):**
   - `shared/src/generic/`: 100% product-agnostic primitives (`brand`, `crypto`, `db`, `env`, `http`, `httpClient`, `imageStorage`, `logger`, `migrate`, `money`, `ntfy`, `scrub`, `singleflight`). **Forbidden from importing `shared/src/product/`, `domains/`, or `apps/`.**
   - `shared/src/product/`: resale-specific cross-domain vocabulary (`channelCatalog`, `coreTypes`, `kysely`, marketplace-token `scrub`).
   - `domains/{inventory,listings,negotiation,channels}/`: self-contained vertical slices owning their own `SPEC.md`, `features/`, `migrations/`, `src/`, and `test/`. Cross-domain imports must pass through each domain's `src/index.ts` barrel and obey the acyclic DAG (`inventory` -> `listings` / `negotiation`; `channels` is independent).
   - `apps/{worker,webhook-ingress,migrate}/`: thin composition roots with **zero raw SQL**.

## Alternatives Considered

- **Native JS `number` floats with `Math.round`:** Fails on base-10 half-cent boundaries (`1.005`, `35.855`) and loses precision in chained fee-parity division.
- **Flat `src/services/`, `src/models/`, `src/controllers/` folders:** Scatters each feature across multiple folders and invites circular dependencies.

## Consequences

- **Positive:** Exact penny-accurate fee calculations across all 15 channels (including Poshmark's under-\$15 flat-fee cliff); mechanically enforced module boundaries that resist rot from both humans and AI agents.
- **Negative:** Slight ceremony when adding new cross-domain exports (you must expose them on purpose through a domain barrel and covered by tests so `knip` passes).

## Enforcement / Verification

- **Static architectural sensors in `npm run check`:** `eslint.config.mjs` (import DAG + `generic ↛ product` + Prickles `TA1` complexity/depth/lines), `.dependency-cruiser.cjs`, `knip.json`, `.jscpd.json`, `biome.json`.
- **Behavioral & mutation sensors:** `shared/test/properties.test.ts` (`fast-check` net-parity & round-trip invariants across 500+ randomized inputs) and `npm run mutate` (Stryker mutation testing targeting `money.ts`, `scrub.ts`, and `singleflight.ts`).
