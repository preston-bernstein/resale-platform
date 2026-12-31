---
id: "0002"
status: accepted
tool: Resale Platform Vertical Domains
reason: 1-of-1 anti-double-sell locking, fee-parity translation, negotiation floor guards, and multi-marketplace ACL adapters are product-specific domain logic.
custom_reason: No self-hosted FOSS tool combines 1-of-1 PostgreSQL reservation locks, fee-parity pricing, and multi-channel resale adapters.
alternative: ERPNext, InvenTree, Medusa (public docs read 2026-12-31, none installed). Vendoo and List Perfectly are closed SaaS.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/docs/ARCHITECTURE.md
  - https://github.com/frappe/erpnext
  - https://github.com/inventree/InvenTree
  - https://github.com/medusajs/medusa
  - https://github.com/frappe/ecommerce_integrations
  - https://github.com/JamesonRGrieve/frappe-ebay-sync
  - https://github.com/haashimrehan/erpnext-etsy
  - https://inventree.org/plugins/
  - https://medusajs.com/integrations/@jytextilesmedusa-plugin-etsy-sync
recheck: 2027-06-01
---
# 0002: Build Vertical Resale Domains

The four vertical domains (`inventory`, `listings`, `negotiation`, `channels`) own canonical state transitions, 1-of-1 sale locking, and marketplace translation behind strict DAG boundaries enforced by `dependency-cruiser` and Vitest fitness tests.

## Alternatives

These facts come from public docs and repository pages, read on 2026-12-31. Nobody installed or trialed any of them.

| Tool | License | Marketplace integrations found (eBay, Etsy, Reverb, Discogs) |
|---|---|---|
| ERPNext | GPL-3.0 | Third-party only: an [eBay sync](https://github.com/JamesonRGrieve/frappe-ebay-sync) (AGPL-3.0) and an [Etsy app](https://github.com/haashimrehan/erpnext-etsy). The [official set](https://github.com/frappe/ecommerce_integrations) lists Shopify, Unicommerce, Zenoti and Amazon. |
| InvenTree | MIT | None on its [plugins page](https://inventree.org/plugins/). The full community list was not checked. |
| Medusa | MIT core, some paid enterprise packages | A third-party [Etsy plugin](https://medusajs.com/integrations/@jytextilesmedusa-plugin-etsy-sync). |

None of the three documented a delist on other marketplaces when an item sells on one.
