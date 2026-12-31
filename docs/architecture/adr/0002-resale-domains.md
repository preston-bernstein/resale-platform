---
id: "0002"
status: accepted
tool: Resale Platform Vertical Domains
reason: 1-of-1 anti-double-sell locking, fee-parity translation, negotiation floor guards, and multi-marketplace ACL adapters are product-specific domain logic.
custom_reason: No self-hosted FOSS tool combines 1-of-1 PostgreSQL reservation locks, fee-parity pricing, and multi-channel resale adapters.
alternative: ERPNext, InvenTree and Medusa manage stock or run a store, with no cross-marketplace delist on sale that we know of (not evaluated). Vendoo and List Perfectly are closed SaaS.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
  - https://github.com/frappe/erpnext
  - https://github.com/inventree/InvenTree
  - https://github.com/medusajs/medusa
recheck: 2027-06-01
---
# 0002: Build Vertical Resale Domains

The four vertical domains (`inventory`, `listings`, `negotiation`, `channels`) own canonical state transitions, 1-of-1 sale locking, and marketplace translation behind strict DAG boundaries enforced by `dependency-cruiser` and Vitest fitness tests.
