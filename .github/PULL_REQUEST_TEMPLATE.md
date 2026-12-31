## Summary
<!-- Keep PRs small and short-lived (<1-2 days, Trunk-Based Development). -->
- **Domain / Scope:** <!-- inventory | listings | negotiation | channels | shared | worker | webhook-ingress | migrate | docker | ci | deps | repo -->
- **Change Kind (Tidy First?):**
  - [ ] Behavioral change (`feat` / `fix`) — includes unit/integration test proving behavior (`TS1`)
  - [ ] Structural tidying (`refactor` / `chore` — kept separate from behavioral changes)
  - [ ] Docs / CI / Tests only (`docs` / `ci` / `test`)

## Verification ("One Gate")
- [ ] `npm run check` passed locally (Biome, ESLint `TA1`/`F5`, `tsc`, `dependency-cruiser`, Knip, `jscpd` 0%, Squawk SQL, `docs:check`, Vitest + 7 Fitness Laws, build)
- [ ] If exports, module boundaries, or HTTP routes changed: ran `npm run docs:generate` and committed updated artifacts
- [ ] If architecturally significant: added or superseded an ADR in `docs/architecture/adr/` (`P8`)
- [ ] No secrets or `.env` values committed (Gitleaks clean)
- [ ] Commit messages follow Conventional Commits with domain scope (`type(scope): subject`)
- [ ] PostgreSQL `FORCE RLS`, `security_invoker`, and least-privilege role invariants preserved
