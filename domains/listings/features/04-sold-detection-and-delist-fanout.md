# Feature Spec 04 — Sold Detection & Anti-Double-Sell Delist Fan-Out

**Domain:** `listings`
**Status:** Implemented (Design Spec: live schema in [migrations/](../migrations/), live API in [docs/api/](../../../docs/api/README.md))
**Stack:** PostgreSQL atomic transaction + Tier 1 inbound webhooks/polling + `ntfy` urgent alerts
**Goal:** Guarantee that the moment a 1-of-1 item sells (or enters `Sale Pending`) on *any* marketplace, every other active listing is locked/delisted immediately—automatically where supported and via urgent push alert where manual.

---

## 1. The 1-of-1 Race Condition Problem
Because every item has quantity = `1`, an un-delisted copy on a second marketplace risks a double-sale, order cancellation penalty, and seller rating hit. Delisting speed and reliability is the single highest-priority workflow in `listings`.

---

## 2. How Sales Enter the System (Three Paths)

1. **Tier 1 Webhooks (Fastest — Seconds):** eBay Marketplace Account/Order notifications, Reverb order webhooks, Etsy/Discogs webhooks (routed into your homelab via Tailscale Funnel / Cloudflare Tunnel / reverse proxy → `channels/` → `listings`).
2. **Tier 1 Lightweight Polling Fallback (Safety Net — Every 2–5 min):** Because webhooks can drop during homelab restarts or ISP blips, a cheap periodic order-poller reconciles recent orders on eBay, Reverb, Discogs, and Etsy.
3. **Manual / Assisted Sale Entry (Tier 2 & Local):** Seller sets the item to `Sale Pending` or `Sold` (with `sale_platform`, `sale_price_cents`, `sale_date`) directly in NocoDB (for example, right after a Facebook Marketplace, OfferUp, Craigslist, Poshmark, or Mercari sale).

---

## 3. Atomic Lock & Fan-Out Sequence

```mermaid
sequenceDiagram
    participant Src as Sale Source (Webhook / Poll / NocoDB)
    participant Inv as PostgreSQL (inventory.items)
    participant Lst as listings Worker
    participant API as Tier 1 Channels (eBay/Reverb/Discogs/Etsy)
    participant Ntfy as ntfy (Tier 2 Assisted Alerts)

    Src->>Inv: Atomic UPDATE status='Sold' (WHERE status IN ('Listed','Sale Pending'))
    Inv-->>Lst: Outbox event: item.sold (priority 1)
    Lst->>Lst: Mark selling channel_listing = 'sold_here'
    Lst->>Lst: Mark all other active/paused listings = 'delist_pending'
    par Parallel Delist Fan-Out
        Lst->>API: delist(external_listing_id)
        API-->>Lst: { ok: true } -> status = 'delisted'
    and Assisted Channels
        Lst->>Ntfy: Urgent push: "SOLD on eBay! Delist on FB Marketplace & OfferUp" + direct URLs
    end
```

### Double-Sale Collision Guard
If two sales arrive nearly simultaneously (for example, eBay webhook + Discogs order poll):
- The first transaction wins the atomic `UPDATE inventory.items SET status = 'Sold' WHERE id = $1 AND status IN ('Listed', 'Sale Pending')`.
- The second transaction sees `0 rows updated` (already `Sold` on another platform) → **never overwrites the first sale** → logs a `CRITICAL` conflict record in `listings.sale_conflicts` and fires a max-priority **ntfy** alert so the seller can resolve the rare double-sale immediately.

---

## 4. Soft-Lock Behavior (`Sale Pending`)
When an offer is accepted awaiting buyer payment, or a local Facebook/Craigslist buyer is on their way:
- Setting `inventory.items.status = 'Sale Pending'` triggers `priority = 1` **`pause`** jobs on channels that support pausing/hiding without losing listing history (for example, eBay out-of-stock / quantity `0`, Reverb/Discogs draft/pause, Poshmark "Not For Sale").
- If the buyer backs out (`Sale Pending` → `Listed`), `listings` enqueues `resume` jobs cleanly without triggering a full relist cooldown where native pause was used.

---

## 5. Acceptance Criteria
- [ ] Inbound Tier 1 order event atomically transitions `inventory.items` to `Sold` and sets the winning `channel_listings` row to `sold_here`.
- [ ] All other `active` / `paused` channel listings for that item immediately receive `priority = 1` `delist` jobs (and transition to `delist_pending`).
- [ ] `assisted` channels trigger an urgent **ntfy** notification containing the item title, winning platform, and clickable `external_url`s to delist.
- [ ] Concurrent sale events on two channels do not overwrite each other and deterministically raise a `listings.sale_conflicts` critical alert.
- [ ] Delist jobs are idempotent (`not_found` from a marketplace already ended counts as `delisted`).
