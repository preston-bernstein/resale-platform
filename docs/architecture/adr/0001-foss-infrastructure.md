---
id: "0001"
status: accepted
tool: PostgreSQL 18 + NocoDB + Fastify + React/Vite PWA + ntfy
reason: Adopt proven FOSS primitives for storage, RLS, HTTP, logging, media processing, OAuth, and alerts instead of custom infrastructure.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/adr/README.md
recheck: 2027-06-01
---
# 0001: Adopt FOSS Infrastructure Primitives

Resale Platform uses PostgreSQL 18 with `FORCE ROW LEVEL SECURITY`, NocoDB as a disposable UI skin, Fastify with Zod, Pino, Sharp, `oauth4webapi`, and `ntfy`. Full decision records live in `docs/adr/`.
