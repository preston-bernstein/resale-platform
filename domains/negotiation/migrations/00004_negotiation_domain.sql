-- +goose Up
-- Migration 00004: Domain 3 (negotiation) — cascading policies, Level 0 native rule sync,
-- OCC-versioned threads, immutable append-only offer_events, unified 1-of-1 reservations,
-- outbound proactive offer ledger, and security_invoker visibility view.

CREATE SCHEMA IF NOT EXISTS negotiation AUTHORIZATION resale_migrator;
GRANT USAGE ON SCHEMA negotiation TO resale_app, resale_worker_dispatcher, nocodb_tenant_group;

-- ============================================================================
-- 1. Cascading Negotiation Policies
-- ============================================================================
CREATE TABLE negotiation.policies (
  id                         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                  UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  scope_type                 TEXT        NOT NULL CHECK (scope_type IN ('tenant_default','channel_default','item_override')),
  channel                    TEXT        REFERENCES core.channels(id),
  item_id                    UUID,
  offers_enabled             BOOLEAN     NOT NULL DEFAULT true,
  auto_accept_enabled        BOOLEAN     NOT NULL DEFAULT false,
  auto_decline_enabled       BOOLEAN     NOT NULL DEFAULT true,
  auto_counter_enabled       BOOLEAN     NOT NULL DEFAULT false,
  proactive_offers_enabled   BOOLEAN     NOT NULL DEFAULT false,
  counter_strategy           TEXT        NOT NULL DEFAULT 'midpoint'
                                         CHECK (counter_strategy IN ('midpoint','fixed_step_pct','firm_at_auto_accept','manual')),
  max_counter_rounds         INTEGER     NOT NULL DEFAULT 2 CHECK (max_counter_rounds BETWEEN 0 AND 5),
  stale_days_floor_relax_bps INTEGER     NOT NULL DEFAULT 0 CHECK (stale_days_floor_relax_bps BETWEEN 0 AND 2000),
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),

  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT,
  CHECK (scope_type <> 'tenant_default'  OR (channel IS NULL AND item_id IS NULL)),
  CHECK (scope_type <> 'channel_default' OR (channel IS NOT NULL AND item_id IS NULL)),
  CHECK (scope_type <> 'item_override'   OR (channel IS NOT NULL AND item_id IS NOT NULL))
);
ALTER TABLE negotiation.policies OWNER TO resale_migrator;

CREATE UNIQUE INDEX idx_policies_tenant_default
  ON negotiation.policies (tenant_id) WHERE scope_type = 'tenant_default';
CREATE UNIQUE INDEX idx_policies_channel_default
  ON negotiation.policies (tenant_id, channel) WHERE scope_type = 'channel_default';
CREATE UNIQUE INDEX idx_policies_item_override
  ON negotiation.policies (tenant_id, item_id, channel) WHERE scope_type = 'item_override';

ALTER TABLE negotiation.policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE negotiation.policies FORCE ROW LEVEL SECURITY;

CREATE POLICY policies_tenant_isolation ON negotiation.policies
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON negotiation.policies TO resale_app, nocodb_tenant_group;

CREATE TRIGGER trg_policies_updated_at
  BEFORE UPDATE ON negotiation.policies
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- ============================================================================
-- 2. Level 0 Native Rule Pushdown State
-- ============================================================================
CREATE TABLE negotiation.native_rule_sync (
  channel_listing_id         UUID        PRIMARY KEY,
  tenant_id                  UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  desired_offers_enabled     BOOLEAN     NOT NULL,
  desired_auto_accept_cents  INTEGER     CHECK (desired_auto_accept_cents IS NULL OR desired_auto_accept_cents >= 0),
  desired_auto_decline_cents INTEGER     CHECK (desired_auto_decline_cents IS NULL OR desired_auto_decline_cents >= 0),
  desired_max_discount_pct   INTEGER     CHECK (desired_max_discount_pct IS NULL OR desired_max_discount_pct BETWEEN 0 AND 95),
  applied_rules_json         JSONB,
  sync_status                TEXT        NOT NULL DEFAULT 'pending_push'
                                         CHECK (sync_status IN ('in_sync','pending_push','awaiting_manual','unsupported','error')),
  last_pushed_at             TIMESTAMPTZ,
  last_error                 TEXT,
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, channel_listing_id)
    REFERENCES listings.channel_listings(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE negotiation.native_rule_sync OWNER TO resale_migrator;
CREATE INDEX idx_native_rule_sync_tenant_status ON negotiation.native_rule_sync (tenant_id, sync_status);
ALTER TABLE negotiation.native_rule_sync ENABLE ROW LEVEL SECURITY;
ALTER TABLE negotiation.native_rule_sync FORCE ROW LEVEL SECURITY;

CREATE POLICY native_rule_sync_tenant_isolation ON negotiation.native_rule_sync
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY native_rule_sync_nocodb_select ON negotiation.native_rule_sync
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON negotiation.native_rule_sync TO resale_app;
GRANT SELECT ON negotiation.native_rule_sync TO nocodb_tenant_group;

-- ============================================================================
-- 3. Versioned Negotiation Threads (OCC `version`)
-- ============================================================================
CREATE TABLE negotiation.threads (
  id                          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                   UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  item_id                     UUID        NOT NULL,
  channel_listing_id          UUID        NOT NULL,
  channel                     TEXT        NOT NULL REFERENCES core.channels(id),
  external_thread_id          TEXT,
  buyer_handle                TEXT        NOT NULL DEFAULT 'buyer',
  binding_mode                TEXT        NOT NULL CHECK (binding_mode IN ('binding_instant','binding_payment_pending','non_binding')),
  status                      TEXT        NOT NULL DEFAULT 'open'
                                          CHECK (status IN ('open','awaiting_review','accepted','declined','expired','superseded_by_sale')),
  current_turn                TEXT        NOT NULL DEFAULT 'seller' CHECK (current_turn IN ('seller','buyer','terminal')),
  round_count                 INTEGER     NOT NULL DEFAULT 1 CHECK (round_count >= 1),
  latest_buyer_offer_cents    INTEGER     CHECK (latest_buyer_offer_cents IS NULL OR latest_buyer_offer_cents >= 0),
  latest_seller_counter_cents INTEGER     CHECK (latest_seller_counter_cents IS NULL OR latest_seller_counter_cents >= 0),
  expires_at                  TIMESTAMPTZ,
  version                     INTEGER     NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, channel_listing_id) REFERENCES listings.channel_listings(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE negotiation.threads OWNER TO resale_migrator;

CREATE UNIQUE INDEX idx_threads_external
  ON negotiation.threads (tenant_id, channel, external_thread_id)
  WHERE external_thread_id IS NOT NULL;
CREATE INDEX idx_threads_tenant_item_status ON negotiation.threads (tenant_id, item_id, status);

ALTER TABLE negotiation.threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE negotiation.threads FORCE ROW LEVEL SECURITY;

CREATE POLICY threads_tenant_isolation ON negotiation.threads
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY threads_nocodb_select ON negotiation.threads
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON negotiation.threads TO resale_app;
GRANT SELECT ON negotiation.threads TO nocodb_tenant_group;

CREATE TRIGGER trg_threads_updated_at
  BEFORE UPDATE ON negotiation.threads
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- ============================================================================
-- 4. Immutable Append-Only Offer Events Ledger
-- ============================================================================
CREATE TABLE negotiation.offer_events (
  id                  BIGSERIAL   PRIMARY KEY,
  tenant_id           UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  thread_id           UUID        NOT NULL,
  idempotency_key     TEXT        NOT NULL,
  actor               TEXT        NOT NULL CHECK (actor IN ('buyer','seller_auto','seller_manual','system')),
  event_type          TEXT        NOT NULL CHECK (event_type IN ('offer_submitted','counter_sent','accepted','declined','expired','withdrawn','superseded')),
  amount_cents        INTEGER     CHECK (amount_cents IS NULL OR amount_cents >= 0),
  estimated_net_cents INTEGER,
  buyer_message       TEXT,
  policy_rationale    TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, thread_id) REFERENCES negotiation.threads(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE negotiation.offer_events OWNER TO resale_migrator;

CREATE INDEX idx_offer_events_tenant_thread ON negotiation.offer_events (tenant_id, thread_id, id ASC);

ALTER TABLE negotiation.offer_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE negotiation.offer_events FORCE ROW LEVEL SECURITY;

CREATE POLICY offer_events_tenant_isolation ON negotiation.offer_events
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY offer_events_nocodb_select ON negotiation.offer_events
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT ON negotiation.offer_events TO resale_app;
GRANT USAGE, SELECT ON SEQUENCE negotiation.offer_events_id_seq TO resale_app;
GRANT SELECT ON negotiation.offer_events TO nocodb_tenant_group;

CREATE TRIGGER trg_offer_events_immutable
  BEFORE UPDATE OR DELETE ON negotiation.offer_events
  FOR EACH ROW EXECUTE FUNCTION core.prevent_mutation();

-- ============================================================================
-- 5. Unified 1-of-1 Reservations (API accept lock, payment wait, local pickup)
-- ============================================================================
CREATE TABLE negotiation.reservations (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  item_id            UUID        NOT NULL,
  thread_id          UUID,
  channel            TEXT        NOT NULL REFERENCES core.channels(id),
  kind               TEXT        NOT NULL CHECK (kind IN ('api_accept_inflight','payment_pending','local_pickup')),
  agreed_price_cents INTEGER     CHECK (agreed_price_cents IS NULL OR agreed_price_cents >= 0),
  buyer_label        TEXT,
  status             TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active','converted_sold','released','expired')),
  expires_at         TIMESTAMPTZ NOT NULL,
  expiry_alerted_at  TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),

  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, thread_id) REFERENCES negotiation.threads(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE negotiation.reservations OWNER TO resale_migrator;

-- THE 1-OF-1 STRUCTURAL MUTEX: at most ONE active reservation per item!
CREATE UNIQUE INDEX idx_reservations_one_active_per_item
  ON negotiation.reservations (tenant_id, item_id)
  WHERE status = 'active';

CREATE INDEX idx_reservations_active_expiry
  ON negotiation.reservations (expires_at ASC)
  WHERE status = 'active';

ALTER TABLE negotiation.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE negotiation.reservations FORCE ROW LEVEL SECURITY;

CREATE POLICY reservations_tenant_isolation ON negotiation.reservations
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY reservations_nocodb_select ON negotiation.reservations
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

CREATE POLICY reservations_dispatcher_select ON negotiation.reservations
  FOR SELECT TO resale_worker_dispatcher
  USING (true);

GRANT SELECT, INSERT, UPDATE ON negotiation.reservations TO resale_app;
GRANT SELECT ON negotiation.reservations TO nocodb_tenant_group, resale_worker_dispatcher;

CREATE TRIGGER trg_reservations_updated_at
  BEFORE UPDATE ON negotiation.reservations
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- ============================================================================
-- 6. Seller-Initiated Outbound Offer Ledger (eBay Watchers & Poshmark 90-Day OTL)
-- ============================================================================
CREATE TABLE negotiation.outbound_offers (
  id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  channel_listing_id      UUID        NOT NULL,
  channel                 TEXT        NOT NULL REFERENCES core.channels(id),
  offered_price_cents     INTEGER     NOT NULL CHECK (offered_price_cents >= 0),
  shipping_discount_cents INTEGER     NOT NULL DEFAULT 0 CHECK (shipping_discount_cents >= 0),
  discount_pct_bps        INTEGER     NOT NULL DEFAULT 0 CHECK (discount_pct_bps BETWEEN 0 AND 9500),
  external_offer_id       TEXT,
  status                  TEXT        NOT NULL DEFAULT 'suggested'
                                      CHECK (status IN ('suggested','sent','accepted','expired','skipped_floor')),
  expires_at              TIMESTAMPTZ,
  sent_at                 TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

  FOREIGN KEY (tenant_id, channel_listing_id)
    REFERENCES listings.channel_listings(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE negotiation.outbound_offers OWNER TO resale_migrator;
CREATE INDEX idx_outbound_offers_listing_sent
  ON negotiation.outbound_offers (tenant_id, channel_listing_id, sent_at DESC);

ALTER TABLE negotiation.outbound_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE negotiation.outbound_offers FORCE ROW LEVEL SECURITY;

CREATE POLICY outbound_offers_tenant_isolation ON negotiation.outbound_offers
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY outbound_offers_nocodb_select ON negotiation.outbound_offers
  FOR SELECT TO nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE ON negotiation.outbound_offers TO resale_app;
GRANT SELECT ON negotiation.outbound_offers TO nocodb_tenant_group;

-- ============================================================================
-- 7. Security-Invoker Visibility View for NocoDB
-- ============================================================================
CREATE VIEW negotiation.active_offers_view
  WITH (security_invoker = true) AS
SELECT
  t.id AS thread_id,
  t.tenant_id,
  t.item_id,
  i.title AS item_title,
  t.channel,
  t.buyer_handle,
  t.binding_mode,
  t.status,
  t.round_count,
  ROUND(t.latest_buyer_offer_cents / 100.0, 2)    AS latest_buyer_offer_usd,
  ROUND(t.latest_seller_counter_cents / 100.0, 2) AS latest_seller_counter_usd,
  t.expires_at,
  t.updated_at
FROM negotiation.threads t
JOIN inventory.items i
  ON i.tenant_id = t.tenant_id AND i.id = t.item_id
WHERE t.status IN ('open','awaiting_review');

ALTER VIEW negotiation.active_offers_view OWNER TO resale_migrator;
GRANT SELECT ON negotiation.active_offers_view TO resale_app, nocodb_tenant_group;

-- +goose Down
DROP SCHEMA IF EXISTS negotiation CASCADE;
