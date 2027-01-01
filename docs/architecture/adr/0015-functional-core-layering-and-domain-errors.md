---
id: "0015"
status: accepted
tool: TypeScript functional core
reason: Pure rules stay easy to test when queries and HTTP calls live in outer layers.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
recheck: 2027-06-01
---
# 0015: Functional Core / Imperative Shell Layering & Typed `DomainError` Hierarchy

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** Platform Architecture

## Context

Even when domains are isolated vertically (`domains/{inventory,listings,negotiation,channels}/`), flat `src/` folders inside each domain tend to degrade over time:
1. **Pure business rules mix with PostgreSQL queries and HTTP calls**, making unit tests slow or mock-heavy and reducing mutation-testing reach.
2. **Untyped `throw new Error('...')` strings** leak internal details into HTTP responses or force fragile string-matching in Fastify error handlers.
3. **Oversized files and deeply nested functions** silently erode readability and testability under rapid iteration.

## Decision

1. **Canonical Internal Domain Layers (`domains/<domain>/src/`):**
   - `core/` — 100% pure deterministic logic and domain error classes. Forbidden from importing `repo/`, `adapters/`, `services/`, PostgreSQL/Kysely, or HTTP clients.
   - `repo/` — PostgreSQL data-access functions only. Forbidden from importing `services/` or `adapters/`.
   - `adapters/` — Optional external marketplace HTTP/ACL adapters (used in `domains/channels/src/adapters/`).
   - `services/` — Thin orchestration composing `core/`, `repo/`, and `adapters/`.
   - Root files inside `domains/<domain>/src/` are restricted exclusively to `index.ts` (public barrel) and optional `types.ts`.
2. **Unified `DomainError` Hierarchy:**
   - All domain failures extend `DomainError` (`shared/src/generic/errors.ts`: `ValidationError`, `NotFoundError`, `ConflictError`, `ForbiddenError`, `UnauthorizedError`, `RateLimitError`, `ExternalDependencyError`, `ConfigurationError`).
   - Fastify maps `DomainError` deterministically to RFC-style HTTP status codes and safe error codes via `shared/src/generic/http/httpErrorHandler.ts`, never leaking stack traces or unvalidated strings.
   - Raw `throw new Error(...)` is forbidden inside `domains/*/src/**`.
3. **Strict Structural Caps on Production Source (`src/**/*.ts`):**
   - `max-lines <= 150`, `max-lines-per-function <= 35`, `sonarjs/cognitive-complexity <= 8`, `complexity <= 10`, `max-depth <= 3`, `max-params <= 4`.

## Alternatives Considered

- **Flat per-domain `src/` folders with conventions in docs only:** Conventions without mechanical sensors erode within weeks as features grow.
- **Full Clean Architecture / Hexagonal ceremony with separate DTO/Mapper/UseCase classes per operation:** Excessive boilerplate for a `<100`-item homelab modular monolith; plain typed functions in `core/`, `repo/`, and `services/` preserve clarity with minimal ceremony.

## Consequences

- **Positive:** Pure `core/` rules run in milliseconds with zero DB boot and achieve high V8 coverage and Stryker mutation scores; HTTP status mapping is centralized and consistent; small functions stay easy for both humans and AI agents to reason about.
- **Negative:** Adding a new feature occasionally requires splitting a growing orchestration file into focused modules (`<= 150` lines) and choosing the right `DomainError` subclass.

## Enforcement / Verification

- **Architecture Fitness Law 6** (`shared/test/architecture.fitness.test.ts`): asserts every domain `src/` contains only canonical layer directories plus `index.ts`/`types.ts`.
- **`.dependency-cruiser.cjs`:** enforces `core/ -> !{repo,adapters,services,db,httpClient}` and `repo/ -> !{services,adapters}`.
- **`eslint.config.mjs`:** enforces line, function, cognitive-complexity caps, and bans raw `throw new Error(...)` in `domains/*/src/**`.
