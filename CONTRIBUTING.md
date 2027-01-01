# Contributing — Git, Architecture, Docs & Quality Gates

This repository follows **Thoughtworks Trunk-Based Development (TBD)**, **Kent Beck's *Tidy First?***, and **Prickles ("One Gate", `F5`, `TS1`, `P8`, `AI2`)** practices, enforced automatically locally (via **Lefthook**) and in CI (via **GitHub Actions**). The quoted codes are short labels for those practice rules.

## 1. Branching Strategy (Trunk-Based Development)

- `main` is the single long-lived trunk and is **always green and releasable**.
- **Forbidden anti-patterns:** Direct pushes to `main` and long-lived `develop`, `staging`, or `release/*` branches (both blocked by Lefthook `pre-push`, along with merge commits).
- **Allowed branches (PR-only, <1–2 days):** `type/<topic>` in lower case. The type is a commit type, or `batch`, `story` or `agent`. `scripts/checkBranchName.sh` checks the name in the `pre-push` hook and in CI.
- Integrate via **squash merge** so `main` retains a linear, bisectable history.

## 2. Commit Strategy (Conventional Commits + *Tidy First?*)

Every commit message is validated by **Commitlint** (`commitlint.config.cjs`) in `commit-msg` and in CI:

```text
<type>(<scope>): <lowercase imperative summary (header max 72 chars, no trailing period)>
```

- **Types:** `feat`, `fix`, `style`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `revert`
- **Required Domain Scopes:** `inventory`, `listings`, `negotiation`, `channels`, `shared`, `worker`, `webhook-ingress`, `migrate`, `docker`, `ci`, `deps`, `web-deps`, `main`, `repo` (use `repo` for root docs, `docs/architecture/adr/`, scripts, and `apps/doctor`)
- **Tidy First? Rule:** Never mix structural cleanups with behavioral changes in the same commit:
  1. Commit 1: `refactor(negotiation): extract shared reservation mutex` (zero behavior change)
  2. Commit 2: `feat(negotiation): add mercari counter-offer band` (pure behavior change)

## 3. Architecture, Code, Comments & Living Docs Rules

- **Functional Core / Imperative Shell ([ADR-0015](docs/architecture/adr/0015-functional-core-layering-and-domain-errors.md)):** Put pure rules in `core/`, PostgreSQL queries in `repo/`, external marketplace HTTP in `adapters/`, and orchestration in `services/`. Throw typed `DomainError` subclasses in `domains/*/src/**` (never raw `throw new Error(...)`).
- **Living Tests (Prickles `TS1`):** Every behavioral change (`feat` / `fix`) must ship with a unit, property (`fast-check`), or PGlite integration test proving the behavior.
- **Comments, Prose & TSDoc (Prickles `F5`):**
  - Inline `//` and non-TSDoc `/* */` comments must explain **why** (`WHY:`, `SAFETY:`, `INVARIANT:`, `NOTE:`), never restate *what* the code does (`prickles/why-only-comments`). Commented-out code (`sonarjs/no-commented-code`), `TODO`/`FIXME` (`no-warning-comments`), and comment walls (`prickles/max-comment-bloat`) fail CI.
  - Public API docblocks must be valid, informative TSDoc (`tsdoc/syntax`, `jsdoc/no-types`, `jsdoc/no-defaults`, `jsdoc/informative-docs`).
  - Docs and TSDoc prose are checked for filler/wordiness by **Vale** (`npm run lint:prose`), deduplicated by `npm run dup:docs`, and link-checked by **Lychee** (`npm run lint:links`).
- **ADRs in the Same PR (Prickles `P8`):** Any architecturally significant or hard-to-reverse decision (schema boundary, security invariant, new runtime service, or structural convention) **must** add or supersede a numbered MADR file in `docs/architecture/adr/` in the same PR, and list it in [the decision index](docs/architecture/decisions.md).
- **Docs-as-Code Regeneration ([ADR-0016](docs/architecture/adr/0016-subpath-boundaries-and-docs-as-code.md)):** Never hand-edit `@generated` files (`docs/architecture/dependency-graph.md`, `docs/api/**`, `docs/openapi/operator-api.json`). After changing exports, module imports, or Fastify routes, run `npm run docs:generate` and commit the regenerated output.

## 4. Layered Automated Hooks ("One Gate")

The hooks are in `.githooks/`, and each one runs its section of `lefthook.yml`. Turn them on once per worktree (`npm install` does it too):

```bash
bash scripts/installHooks.sh
brew install gitleaks   # Required: the pre-commit secret scan fails without it
```

The script sets `core.hooksPath=.githooks` for that worktree only. A main checkout that already has hooks in `.git/hooks` keeps them. A worktree that has the setting and then checks out a branch without `.githooks/` runs no hooks: rebase that branch first. To run one hook section by hand, use `npm run hooks:run -- pre-commit`.

- **`pre-commit` (parallel, fast):** Biome check, ESLint on staged `.ts`, `tsc --noEmit`, and Gitleaks staged secret scan.
- **`commit-msg`:** Commitlint Conventional Commits + domain-scope enforcement.
- **`pre-push`:** PR-only TBD branch guard, linear-history (no merge commits) guard, and full 11-gate `npm run check` (including `npm run docs:check`).
- **Preflight check:** Run `npm run doctor` locally (or `npm run doctor -- --ci` in CI) to verify Node version, secrets, and Postgres/Compose readiness.
- **GitHub Actions CI (`.github/workflows/ci.yml` & `codeql.yml`):** Gitleaks secret scan, Commitlint across PR commits, `npm run doctor -- --ci`, all `npm run check` gates + V8 coverage + Stryker mutation gate + `npm audit --omit=dev`, `docker compose config` + Compose smoke test (which builds the images), the shared stack gates (Hadolint among them), Dependency Review, Trivy scan + CycloneDX SBOM, and CodeQL SAST.
