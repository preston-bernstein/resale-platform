# AGENTS.md: Persistent Engineering Brief (Prickles `AI2`)

last-reviewed: 2026-12-31

Authoritative rules for every human developer and AI coding agent working in this repository.

Codes marked "Prickles" (such as `AI2`, `TA1` or `F5`) are short labels for engineering practice rules. This brief states each rule in full.

## Core rules (core stack pack)
The gate for them: `bash scripts/gates.sh run core` (file size, names, complexity, function length, parameters, nesting, duplication).

- Reuse before you write. Search for an existing function or module first. Extend it instead of adding a near copy.
- Put variants in data and in generic code, not in copies. When two things differ only in a type or a value, write one function that takes the type or the value.
- Extract on the second real occurrence. The first guess is too early. Never merge code that looks alike but belongs to different domains.
- No boolean flag arguments. Two behaviors are two functions.
- Organize by domain (orders, billing, auth) and avoid kind folders (utils, helpers, managers). Dependencies point one way: edge to domain, never back.
- A function does one thing at one level of detail. Use guard clauses to return early. Keep it under 50 lines, under 10 branches, at most 4 parameters.
- Names say what a thing is or does. No `data`, `info`, `tmp`, `handle`, `process` as a whole name.
- Prefer composition and plain functions to inheritance. Keep side effects at the edges.
- Fail loudly: return or raise an error with context. Never swallow one. Comments say why.
- Delete dead code and unused options. Concise means fewer concepts. Keep names full.
- A behavior change ships with a test that fails without it. Do not edit generated files; change the generator.
- Never edit a limit or a config to make a run pass. Fix the code. A waiver goes in `.core-allow` with a reason.

## Stack rules
`bash scripts/gates.sh run --matching` checks them all. The ones an agent breaks most:
- **Docker:** every image is `name:major.minor@sha256:...`, runs as a numeric non-root user and has a healthcheck and limits.
- **GitHub Actions:** pin every action by SHA, set `permissions: {}` by default, never put `${{ }}` in `run:`.
- **Shell:** `set -euo pipefail`, quote variables, and a bats test that asserts `$status` and `$output`.
- **Logging:** one Pino JSON line per event. No secrets and no personal data.
- **PostgreSQL:** a new migration only; index every foreign key `concurrently`, one statement per `NO TRANSACTION` file.

## Architecture (Domain-First Modular Monolith + Functional Core / Imperative Shell)
- Every folder under `domains/` owns its `SPEC.md` plus `features`, `migrations`, `src`, and `test` folders.
- Every `domains/<domain>/src` folder uses strict internal layering (enforced by `dependency-cruiser` and Law 6 in `shared/test/architecture.fitness.test.ts`):
  - `index.ts` (public barrel, ONLY cross-domain/app entry point) & `types.ts` (domain DTOs/types)
  - `core`: **100% pure** functional core (zero DB, HTTP, fs, ntfy, repo, adapters, or services)
  - `repo`: PostgreSQL persistence queries only (zero HTTP, ntfy, adapters, or orchestration)
  - `adapters`: optional external HTTP/API gateways (never import `repo` or `services`)
  - `automation`: optional browser automation gateways, with the same import rules as `adapters`
  - `services`: thin orchestration workflows connecting `core` + `repo` + `adapters` + alerts
- **Types:** No `any`, no `@ts-ignore` and no `@ts-nocheck`. Parse external data at the boundary (Zod) instead of casting it.
- **Typed Domain Errors:** A domain failure is a `DomainError` subclass (`ValidationError`, `NotFoundError`, `ConflictError`, `InvalidTransitionError`, `PreconditionError`, `UpstreamError`, or `domains/channels` `Connector*Error`) so Fastify auto-maps it to `{ error, code, requestId, details? }`. Never throw raw `new Error(...)` inside `domains/*/src/**` (banned by ESLint). `core` returns the failure in a `Result` (`#generic/errors.js`); services and adapters call `unwrap` and throw there. `core` throws only `RangeError`, for a programmer bug.
- Strict Three-Tier Hoisting & dependency DAG (enforced by type-aware ESLint, `dependency-cruiser`, and `shared/test/architecture.fitness.test.ts`):
  - Use Node subpath imports (`#generic/*`, `#product/*`, `#inventory`, `#listings`, `#negotiation`, `#channels/webhookIngress`, `#test/*`); deep relative imports (`../../../*`) are forbidden by ESLint.
  - `shared/src/generic` → 100% product-agnostic infrastructure (`brand`, `crypto`, `db`, `env`, `errors`, `http`, `httpClient`, `logger`, `migrate`, `money`, `ntfy`, `oauth`, `scrub`, `singleflight`, grouped in the `http`, `images`, `logging`, `migrations`, `money` and `security` folders); zero dependencies on `product`, `domains`, or `apps`
  - `shared/src/product` → resale-specific shared vocabulary (`coreTypes`, `channelCatalog`, `kysely`, `scrub`); may import `generic`, never `domains` or `apps`
  - `domains/inventory/` → `shared/` only (never `pg`, never `#generic/env.js`)
  - `domains/channels/` → `shared/` only (pure edge ACL; never `pg`, never `#generic/env.js`)
  - `domains/listings/` → `shared/` + `#inventory` barrel only
  - `domains/negotiation/` → `shared/` + `#inventory` barrel only
  - `apps/worker`, `apps/migrate`, `apps/doctor` → thin SQL-free handlers importing domain public barrels only
  - `apps/webhook-ingress` → `shared` + `#channels/webhookIngress` ONLY (zero credential/adapter access)
  - `web` → the Companion Operator PWA (Vite + React, own `package.json` and tests), laid out as `src/app`, `src/features/<domain>` and `src/shared` ([ADR 0019](docs/architecture/adr/0019-react-feature-folders.md)). ESLint and knip cover it; Biome and jscpd skip it. The shared core gate and `npm run web:check` (typecheck, `dependency-cruiser`, tests, build) cover it. Keep pages thin: state and requests live in hooks, markup in small components.
  - UI rule: use Tailwind with shadcn components, always before a custom component. Add a missing one with `npx shadcn@latest add <name>` in `web`. Write no plain HTML control outside `web/src/shared/ui`; lint fails on it.

## Non-Negotiable Security & Data Invariants
- Never weaken PostgreSQL `FORCE ROW LEVEL SECURITY`, `core.tenant_db_roles`, `WITH (security_invoker = true)` views, `ON DELETE RESTRICT`, or immutability triggers.
- Never use raw binary floats for money, always use `shared/src/generic/money/money.ts` (Decimal.js, integer cents) and branded domain types from `shared/src/product/coreTypes.ts`.
- Never roll custom HTTP servers, loggers, rate limiters, date math, EXIF parsers, or CSV/ISBN parsers, reuse the wired FOSS primitives (`fastify`, `pino`, `zod`, `ky`, Decimal.js, `date-fns`, `sharp`, `oauth4webapi`, `isbn3`, `file-type`).
- Never log secrets or use `console.log`/`console.error` (`no-console` is a hard error; use Pino).
- **Comments & Docs Hygiene (Prickles `F5`/`TS1`/`AI2` + Thoughtworks Radar):**
  - Inline `//` comments in production `src` folders MUST explain **WHY** (`// WHY: ...`) or be removed (`prickles/why-only-comments` is a hard ESLint error).
  - Public API docblocks must be valid TSDoc (`tsdoc/syntax`) with zero duplicate JSDoc types (`jsdoc/no-types`) and zero `TODO`/`FIXME`/`HACK` comments (`no-warning-comments`).
  - Never hand-edit generated artifacts under `docs/architecture/`, `docs/api/`, or `docs/openapi/`; regenerate with `npm run docs:generate` and verify with `npm run docs:check`.
  - Keep `AGENTS.md <= 150` lines and `README.md <= 120` lines (enforced by Law 7).
- Document irreversible architectural decisions as MADRs under `docs/architecture/adr/`.

## Single Quality Gate ("One Gate": Prickles `TA1`/`TA2` + Thoughtworks Harness)
Run **`npm run check`** before every commit/PR. It MUST pass with zero errors:
1. `biome check` (formatting only; ESLint is the one linter)
2. `eslint` (type-aware `recommendedTypeChecked`, `max-lines <= 150`, `max-lines-per-function <= 35`, `sonarjs/cognitive-complexity <= 8`, `tsdoc/syntax`, `prickles/why-only-comments`, zero `!` assertions in production code, zero raw `throw new Error` in domains, domain DAG)
3. `tsc --noEmit` (strict TypeScript)
4. `dependency-cruiser` (zero circular deps, orphans, cross-domain bypasses, or internal layer leaks)
5. `knip` (zero dead files, unused exports/subpaths, or ghost deps)
6. `jscpd` (Prickles `TA2`, `0.00%` code duplication across `.ts` and `.sql`)
7. `squawk` (`npm run lint:sql`, PostgreSQL migration DDL safety)
8. `npm run docs:check` (Mermaid arch graph freshness, TypeDoc API freshness, Spectral OpenAPI lint, `markdownlint-cli2`, `dup:docs`, Vale, Lychee)
9. `vitest run` (real PostgreSQL via PGlite + 4-mode RLS + 7 Architecture/Docs Fitness Laws + OpenAPI contract + `fast-check`)
10. `tsc -p tsconfig.build.json` (clean production `dist/` build)
11. `npm run web:check` (the `web` checks)

Then run the shared stack gates: `bash scripts/gates.sh run --matching`, which runs every gate whose pack matches this repo. CI runs the same through the reusable workflow, from the bundle pinned in `.gates-pin`. The core gate holds every function to 50 lines, 10 branches and 4 parameters, tests included, and the repo keeps no lizard baseline. Applied SQL migrations are immutable. Never skip hooks with `--no-verify`.

For pure-logic changes, also run `npm run mutate` (Stryker mutation testing).

## Git, Branching & Commit Rules (Trunk-Based Development + *Tidy First?*)
- **Trunk:** `main` is always green and deployable. No long-lived `develop`, `staging`, or `release/*` branches.
- **Short-lived branches:** `feat/*`, `fix/*`, `refactor/*`, `docs/*`, `test/*`, `chore/*`, `ci/*`, `batch/*` for a planned batch (merge within 1–2 days by squash merge).
- **Tidy First?:** Keep structural refactoring (`refactor(<scope>): ...`) in **separate commits** from behavior changes (`feat(<scope>): ...` / `fix(<scope>): ...`).
- **Conventional Commits (enforced by Lefthook + Commitlint):** `<type>(<scope>): <lowercase imperative subject>` where `<scope>` is one of: `inventory`, `listings`, `negotiation`, `channels`, `shared`, `worker`, `webhook-ingress`, `migrate`, `docker`, `ci`, `deps`, `web-deps`, `main`, `repo`.
