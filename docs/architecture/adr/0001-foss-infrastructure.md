---
id: "0001"
status: accepted
tool: PostgreSQL 18
reason: PostgreSQL enforces tenant isolation with row-level security, so the application does not have to.
sources:
  - https://github.com/postgres/postgres
recheck: 2027-06-01
---
# 0001: Adopt PostgreSQL for Storage and Row-Level Security

PostgreSQL is the only source of truth. Every tenant table uses `FORCE ROW LEVEL SECURITY`. This record first covered five tools. NocoDB, Fastify, the React PWA and ntfy now have their own records (0004 to 0007).
