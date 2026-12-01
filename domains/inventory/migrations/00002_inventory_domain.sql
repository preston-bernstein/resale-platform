-- +goose Up
-- Migration 00002: Domain 1 (inventory) — canonical 1-of-1 items, 6 category satellites,
-- locations, vocabularies, photos, phone pairing tokens, immutable price_history, outbox, and views.

CREATE SCHEMA IF NOT EXISTS inventory AUTHORIZATION resale_migrator;
GRANT USAGE ON SCHEMA inventory TO resale_app, resale_worker_dispatcher, nocodb_tenant_group;

-- ============================================================================
-- 1. Physical Storage Locations (Room -> Shelf -> Bin hierarchy)
-- ============================================================================
CREATE TABLE inventory.locations (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  code               CITEXT      NOT NULL CHECK (length(trim(code)) BETWEEN 1 AND 64),
  label              TEXT        NOT NULL CHECK (length(trim(label)) > 0),
  parent_location_id UUID,
  notes              TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, parent_location_id)
    REFERENCES inventory.locations(tenant_id, id) ON DELETE SET NULL (parent_location_id)
);
ALTER TABLE inventory.locations OWNER TO resale_migrator;
ALTER TABLE inventory.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.locations FORCE ROW LEVEL SECURITY;

CREATE POLICY locations_tenant_isolation ON inventory.locations
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON inventory.locations TO resale_app, nocodb_tenant_group;

-- ============================================================================
-- 2. Controlled Seeded Vocabularies (brands, colors, materials, departments)
-- ============================================================================
CREATE TABLE inventory.vocab_terms (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID        NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  kind           TEXT        NOT NULL CHECK (kind IN ('brand','color','material','department')),
  canonical_name CITEXT      NOT NULL CHECK (length(trim(canonical_name)) BETWEEN 1 AND 255),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, kind, canonical_name)
);
ALTER TABLE inventory.vocab_terms OWNER TO resale_migrator;
ALTER TABLE inventory.vocab_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.vocab_terms FORCE ROW LEVEL SECURITY;

CREATE POLICY vocab_terms_tenant_isolation ON inventory.vocab_terms
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON inventory.vocab_terms TO resale_app, nocodb_tenant_group;

-- Reusable seeder harvested from resale-inventory migration 012.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION inventory.seed_default_vocab(p_tenant_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, inventory
AS $$
BEGIN
  INSERT INTO inventory.vocab_terms (tenant_id, kind, canonical_name)
  SELECT p_tenant_id, v.kind, v.name
  FROM (VALUES
    ('color','Black'),('color','White'),('color','Gray'),('color','Navy'),
    ('color','Red'),('color','Blue'),('color','Green'),('color','Yellow'),
    ('color','Orange'),('color','Purple'),('color','Pink'),('color','Brown'),
    ('color','Beige'),('color','Multicolor'),
    ('material','Cotton'),('material','Polyester'),('material','Wool'),('material','Denim'),
    ('material','Leather'),('material','Silk'),('material','Linen'),('material','Cashmere'),
    ('material','Nylon'),('material','Spandex'),('material','Rayon'),('material','Fleece'),
    ('material','Suede'),('material','Canvas'),
    ('department','Men''s'),('department','Women''s'),('department','Kids'''),
    ('department','Unisex'),('department','Baby'),
    ('brand','Nike'),('brand','Adidas'),('brand','Levi''s'),('brand','Zara'),
    ('brand','H&M'),('brand','Gap'),('brand','Old Navy'),('brand','Ralph Lauren'),
    ('brand','Tommy Hilfiger'),('brand','Calvin Klein'),('brand','Coach'),
    ('brand','Michael Kors'),('brand','Patagonia'),('brand','The North Face'),
    ('brand','Lululemon'),('brand','Under Armour'),('brand','Vans'),
    ('brand','Converse'),('brand','New Balance'),('brand','Champion'),
    ('brand','Carhartt'),('brand','J.Crew'),('brand','Banana Republic'),
    ('brand','American Eagle'),('brand','Free People')
  ) AS v(kind, name)
  ON CONFLICT (tenant_id, kind, canonical_name) DO NOTHING;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION inventory.seed_default_vocab(UUID) OWNER TO resale_migrator;
REVOKE ALL ON FUNCTION inventory.seed_default_vocab(UUID) FROM PUBLIC;

CREATE POLICY vocab_terms_migrator_seed ON inventory.vocab_terms
  FOR ALL TO resale_migrator USING (true) WITH CHECK (true);

SELECT inventory.seed_default_vocab('00000000-0000-4000-8000-000000000000');

-- ============================================================================
-- 3. Canonical Core Table: inventory.items
-- ============================================================================
CREATE TABLE inventory.items (
  id                      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID         NOT NULL DEFAULT core.effective_tenant_id() REFERENCES core.tenants(id) ON DELETE RESTRICT,
  internal_sku            TEXT         CHECK (internal_sku IS NULL OR length(trim(internal_sku)) BETWEEN 1 AND 64),
  category                TEXT         NOT NULL
                                       CHECK (category IN ('book','clothing','electronics','music_media','music_gear','general')),
  title                   TEXT         NOT NULL CHECK (length(trim(title)) > 0),
  description             TEXT,
  status                  TEXT         NOT NULL DEFAULT 'Unlisted'
                                       CHECK (status IN ('Unlisted','Listed','Sale Pending','Sold','Removed','Donated','Discarded')),
  location_id             UUID,
  weight_oz               INTEGER      CHECK (weight_oz IS NULL OR weight_oz >= 0),
  length_in               NUMERIC(6,2) CHECK (length_in IS NULL OR length_in >= 0),
  width_in                NUMERIC(6,2) CHECK (width_in IS NULL OR width_in >= 0),
  height_in               NUMERIC(6,2) CHECK (height_in IS NULL OR height_in >= 0),
  acquisition_cost_cents  INTEGER      NOT NULL DEFAULT 0 CHECK (acquisition_cost_cents >= 0),
  acquisition_date        DATE         NOT NULL DEFAULT CURRENT_DATE,
  listing_price_cents     INTEGER      CHECK (listing_price_cents IS NULL OR listing_price_cents >= 0),
  floor_price_cents       INTEGER      CHECK (floor_price_cents IS NULL OR floor_price_cents >= 0),
  auto_accept_price_cents INTEGER      CHECK (auto_accept_price_cents IS NULL OR auto_accept_price_cents >= 0),
  target_net_floor_cents  INTEGER      CHECK (target_net_floor_cents IS NULL OR target_net_floor_cents >= 0),
  sale_price_cents        INTEGER      CHECK (sale_price_cents IS NULL OR sale_price_cents >= 0),
  sale_platform           TEXT         REFERENCES core.channels(id),
  sale_date               DATE,
  notes                   TEXT,
  created_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id)
    REFERENCES inventory.locations(tenant_id, id) ON DELETE SET NULL (location_id),

  -- Lifecycle & pricing invariants
  CHECK (status NOT IN ('Listed','Sale Pending') OR listing_price_cents IS NOT NULL),
  CHECK (status <> 'Sold' OR (sale_price_cents IS NOT NULL AND sale_date IS NOT NULL AND sale_platform IS NOT NULL)),
  CHECK (floor_price_cents IS NULL OR listing_price_cents IS NULL OR floor_price_cents <= listing_price_cents),
  CHECK (auto_accept_price_cents IS NULL OR floor_price_cents IS NULL OR auto_accept_price_cents >= floor_price_cents),
  CHECK (auto_accept_price_cents IS NULL OR listing_price_cents IS NULL OR auto_accept_price_cents <= listing_price_cents)
);
ALTER TABLE inventory.items OWNER TO resale_migrator;

CREATE UNIQUE INDEX idx_items_tenant_sku
  ON inventory.items (tenant_id, internal_sku) WHERE internal_sku IS NOT NULL;
CREATE INDEX idx_items_tenant_status          ON inventory.items (tenant_id, status);
CREATE INDEX idx_items_tenant_category_status ON inventory.items (tenant_id, category, status);
CREATE INDEX idx_items_tenant_created_at      ON inventory.items (tenant_id, created_at DESC);
CREATE INDEX idx_items_tenant_sale_date       ON inventory.items (tenant_id, sale_date) WHERE sale_date IS NOT NULL;

ALTER TABLE inventory.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.items FORCE ROW LEVEL SECURITY;

CREATE POLICY items_tenant_isolation ON inventory.items
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());

CREATE POLICY items_migrator_all ON inventory.items
  FOR ALL TO resale_migrator
  USING (true)
  WITH CHECK (true);

-- No DELETE privilege for NocoDB OR resale_app: items are soft-retired (Removed / Donated / Discarded).
GRANT SELECT, INSERT, UPDATE ON inventory.items TO resale_app, nocodb_tenant_group;

-- Enforce: immutable category, valid 1-of-1 status transitions, and immutable Sold financial fields.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION inventory.enforce_item_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_allowed BOOLEAN := false;
BEGIN
  IF NEW.category IS DISTINCT FROM OLD.category THEN
    RAISE EXCEPTION 'inventory.items.category is immutable';
  END IF;

  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'inventory.items.tenant_id is immutable';
  END IF;

  IF OLD.status = 'Sold' THEN
    IF NEW.status <> 'Sold' THEN
      RAISE EXCEPTION 'Transition Sold -> % is not permitted', NEW.status;
    END IF;
    IF NEW.sale_price_cents IS DISTINCT FROM OLD.sale_price_cents
       OR NEW.sale_platform IS DISTINCT FROM OLD.sale_platform
       OR NEW.sale_date IS DISTINCT FROM OLD.sale_date THEN
      RAISE EXCEPTION 'Sale financial fields (sale_price_cents, sale_platform, sale_date) are immutable once Sold';
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_allowed := CASE OLD.status
      WHEN 'Unlisted'     THEN NEW.status IN ('Listed','Donated','Discarded')
      WHEN 'Listed'       THEN NEW.status IN ('Unlisted','Sale Pending','Removed','Donated','Discarded')
      WHEN 'Sale Pending' THEN NEW.status IN ('Listed','Sold')
      ELSE false
    END;
    IF NOT v_allowed THEN
      RAISE EXCEPTION 'Transition % -> % is not permitted', OLD.status, NEW.status;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION inventory.enforce_item_invariants() OWNER TO resale_migrator;

CREATE TRIGGER trg_items_invariants
  BEFORE UPDATE ON inventory.items
  FOR EACH ROW EXECUTE FUNCTION inventory.enforce_item_invariants();

-- ============================================================================
-- 4. Category Satellite Tables (Fowler Class Table Inheritance + JSONB hybrid)
-- ============================================================================
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION inventory.assert_item_category()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_expected TEXT := TG_ARGV[0];
  v_actual   TEXT;
BEGIN
  SELECT category INTO v_actual
  FROM inventory.items
  WHERE tenant_id = NEW.tenant_id AND id = NEW.item_id;

  IF v_actual IS NULL THEN
    RAISE EXCEPTION 'Item % not found for tenant %', NEW.item_id, NEW.tenant_id;
  END IF;
  IF v_actual <> v_expected THEN
    RAISE EXCEPTION 'Satellite % requires items.category = %, got %', TG_TABLE_NAME, v_expected, v_actual;
  END IF;
  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION inventory.assert_item_category() OWNER TO resale_migrator;

-- 4.1 book_details
CREATE TABLE inventory.book_details (
  item_id       UUID PRIMARY KEY,
  tenant_id     UUID NOT NULL DEFAULT core.effective_tenant_id(),
  isbn          TEXT,
  author        TEXT NOT NULL CHECK (length(trim(author)) > 0),
  publisher     TEXT,
  edition_notes TEXT,
  condition     TEXT NOT NULL CHECK (condition IN ('Poor','Acceptable','Good','Very Good','Like New')),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.book_details OWNER TO resale_migrator;
CREATE UNIQUE INDEX idx_book_details_tenant_isbn
  ON inventory.book_details (tenant_id, isbn) WHERE isbn IS NOT NULL;
CREATE INDEX idx_book_details_tenant_condition ON inventory.book_details (tenant_id, condition);
ALTER TABLE inventory.book_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.book_details FORCE ROW LEVEL SECURITY;
CREATE POLICY book_details_tenant_isolation ON inventory.book_details
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE ON inventory.book_details TO resale_app, nocodb_tenant_group;
CREATE POLICY book_details_migrator_all ON inventory.book_details FOR ALL TO resale_migrator USING (true) WITH CHECK (true);
CREATE TRIGGER trg_book_details_category
  BEFORE INSERT OR UPDATE ON inventory.book_details
  FOR EACH ROW EXECUTE FUNCTION inventory.assert_item_category('book');

-- 4.2 clothing_details
CREATE TABLE inventory.clothing_details (
  item_id          UUID         PRIMARY KEY,
  tenant_id        UUID         NOT NULL DEFAULT core.effective_tenant_id(),
  brand            TEXT         NOT NULL CHECK (length(trim(brand)) > 0),
  brand_id         UUID,
  size_label       TEXT         NOT NULL CHECK (length(trim(size_label)) > 0),
  color_id         UUID,
  material_id      UUID,
  department_id    UUID,
  pit_to_pit_in    NUMERIC(6,2) CHECK (pit_to_pit_in IS NULL OR pit_to_pit_in >= 0),
  length_in        NUMERIC(6,2) CHECK (length_in IS NULL OR length_in >= 0),
  sleeve_length_in NUMERIC(6,2) CHECK (sleeve_length_in IS NULL OR sleeve_length_in >= 0),
  waist_in         NUMERIC(6,2) CHECK (waist_in IS NULL OR waist_in >= 0),
  rise_in          NUMERIC(6,2) CHECK (rise_in IS NULL OR rise_in >= 0),
  inseam_in        NUMERIC(6,2) CHECK (inseam_in IS NULL OR inseam_in >= 0),
  leg_opening_in   NUMERIC(6,2) CHECK (leg_opening_in IS NULL OR leg_opening_in >= 0),
  hip_in           NUMERIC(6,2) CHECK (hip_in IS NULL OR hip_in >= 0),
  condition        TEXT         NOT NULL CHECK (condition IN ('NWT','NWOT','EUC','GUC','Fair')),
  FOREIGN KEY (tenant_id, item_id)       REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, brand_id)      REFERENCES inventory.vocab_terms(tenant_id, id) ON DELETE SET NULL (brand_id),
  FOREIGN KEY (tenant_id, color_id)      REFERENCES inventory.vocab_terms(tenant_id, id) ON DELETE SET NULL (color_id),
  FOREIGN KEY (tenant_id, material_id)   REFERENCES inventory.vocab_terms(tenant_id, id) ON DELETE SET NULL (material_id),
  FOREIGN KEY (tenant_id, department_id) REFERENCES inventory.vocab_terms(tenant_id, id) ON DELETE SET NULL (department_id)
);
ALTER TABLE inventory.clothing_details OWNER TO resale_migrator;
CREATE INDEX idx_clothing_details_tenant_condition ON inventory.clothing_details (tenant_id, condition);
ALTER TABLE inventory.clothing_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.clothing_details FORCE ROW LEVEL SECURITY;
CREATE POLICY clothing_details_tenant_isolation ON inventory.clothing_details
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE ON inventory.clothing_details TO resale_app, nocodb_tenant_group;
CREATE POLICY clothing_details_migrator_all ON inventory.clothing_details FOR ALL TO resale_migrator USING (true) WITH CHECK (true);
CREATE TRIGGER trg_clothing_details_category
  BEFORE INSERT OR UPDATE ON inventory.clothing_details
  FOR EACH ROW EXECUTE FUNCTION inventory.assert_item_category('clothing');

-- 4.3 electronics_details
CREATE TABLE inventory.electronics_details (
  item_id              UUID         PRIMARY KEY,
  tenant_id            UUID         NOT NULL DEFAULT core.effective_tenant_id(),
  device_type          TEXT         NOT NULL DEFAULT 'laptop',
  brand                TEXT         NOT NULL CHECK (length(trim(brand)) > 0),
  model                TEXT         NOT NULL CHECK (length(trim(model)) > 0),
  serial_or_imei       TEXT,
  processor            TEXT,
  ram_gb               INTEGER      CHECK (ram_gb IS NULL OR ram_gb > 0),
  storage_gb           INTEGER      CHECK (storage_gb IS NULL OR storage_gb > 0),
  screen_size_in       NUMERIC(5,2) CHECK (screen_size_in IS NULL OR screen_size_in > 0),
  battery_health_pct   INTEGER      CHECK (battery_health_pct IS NULL OR battery_health_pct BETWEEN 0 AND 100),
  battery_cycle_count  INTEGER      CHECK (battery_cycle_count IS NULL OR battery_cycle_count >= 0),
  accessories_included TEXT,
  condition            TEXT         NOT NULL CHECK (condition IN ('New','Excellent','Good','Fair','For Parts')),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.electronics_details OWNER TO resale_migrator;
CREATE INDEX idx_electronics_details_tenant_condition ON inventory.electronics_details (tenant_id, condition);
ALTER TABLE inventory.electronics_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.electronics_details FORCE ROW LEVEL SECURITY;
CREATE POLICY electronics_details_tenant_isolation ON inventory.electronics_details
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE ON inventory.electronics_details TO resale_app, nocodb_tenant_group;
CREATE POLICY electronics_details_migrator_all ON inventory.electronics_details FOR ALL TO resale_migrator USING (true) WITH CHECK (true);
CREATE TRIGGER trg_electronics_details_category
  BEFORE INSERT OR UPDATE ON inventory.electronics_details
  FOR EACH ROW EXECUTE FUNCTION inventory.assert_item_category('electronics');

-- 4.4 music_media_details (Discogs Goldmine 1:1)
CREATE TABLE inventory.music_media_details (
  item_id            UUID    PRIMARY KEY,
  tenant_id          UUID    NOT NULL DEFAULT core.effective_tenant_id(),
  discogs_release_id BIGINT  CHECK (discogs_release_id IS NULL OR discogs_release_id > 0),
  artist             TEXT    NOT NULL CHECK (length(trim(artist)) > 0),
  release_title      TEXT    NOT NULL CHECK (length(trim(release_title)) > 0),
  format             TEXT    NOT NULL DEFAULT 'LP',
  label              TEXT,
  catalog_number     TEXT,
  release_year       INTEGER CHECK (release_year IS NULL OR release_year BETWEEN 1880 AND 2100),
  condition          TEXT    NOT NULL CHECK (condition IN ('M','NM','VG+','VG','G+','G','F','P')),
  sleeve_condition   TEXT    CHECK (sleeve_condition IS NULL OR sleeve_condition IN ('M','NM','VG+','VG','G+','G','F','P','Generic','Not Graded','No Cover')),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.music_media_details OWNER TO resale_migrator;
CREATE INDEX idx_music_media_tenant_release ON inventory.music_media_details (tenant_id, discogs_release_id) WHERE discogs_release_id IS NOT NULL;
ALTER TABLE inventory.music_media_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.music_media_details FORCE ROW LEVEL SECURITY;
CREATE POLICY music_media_details_tenant_isolation ON inventory.music_media_details
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE ON inventory.music_media_details TO resale_app, nocodb_tenant_group;
CREATE POLICY music_media_details_migrator_all ON inventory.music_media_details FOR ALL TO resale_migrator USING (true) WITH CHECK (true);
CREATE TRIGGER trg_music_media_details_category
  BEFORE INSERT OR UPDATE ON inventory.music_media_details
  FOR EACH ROW EXECUTE FUNCTION inventory.assert_item_category('music_media');

-- 4.5 music_gear_details (Reverb scale 1:1)
CREATE TABLE inventory.music_gear_details (
  item_id          UUID    PRIMARY KEY,
  tenant_id        UUID    NOT NULL DEFAULT core.effective_tenant_id(),
  make             TEXT    NOT NULL CHECK (length(trim(make)) > 0),
  model            TEXT    NOT NULL CHECK (length(trim(model)) > 0),
  year_or_era      TEXT,
  finish           TEXT,
  serial_number    TEXT,
  functional_notes TEXT,
  includes_case    BOOLEAN NOT NULL DEFAULT false,
  condition        TEXT    NOT NULL CHECK (condition IN ('Brand New','Mint','Excellent','Very Good','Good','Fair','Poor','Non Functioning')),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.music_gear_details OWNER TO resale_migrator;
CREATE INDEX idx_music_gear_tenant_condition ON inventory.music_gear_details (tenant_id, condition);
ALTER TABLE inventory.music_gear_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.music_gear_details FORCE ROW LEVEL SECURITY;
CREATE POLICY music_gear_details_tenant_isolation ON inventory.music_gear_details
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE ON inventory.music_gear_details TO resale_app, nocodb_tenant_group;
CREATE POLICY music_gear_details_migrator_all ON inventory.music_gear_details FOR ALL TO resale_migrator USING (true) WITH CHECK (true);
CREATE TRIGGER trg_music_gear_details_category
  BEFORE INSERT OR UPDATE ON inventory.music_gear_details
  FOR EACH ROW EXECUTE FUNCTION inventory.assert_item_category('music_gear');

-- 4.6 general_details (long-tail JSONB escape hatch with GIN index)
CREATE TABLE inventory.general_details (
  item_id         UUID  PRIMARY KEY,
  tenant_id       UUID  NOT NULL DEFAULT core.effective_tenant_id(),
  brand           TEXT,
  model_or_maker  TEXT,
  era_or_year     TEXT,
  material        TEXT,
  attributes_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  condition       TEXT  NOT NULL CHECK (condition IN ('New','Like New','Very Good','Good','Acceptable','For Parts')),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.general_details OWNER TO resale_migrator;
CREATE INDEX idx_general_details_tenant_attrs_gin ON inventory.general_details USING GIN (attributes_json);
ALTER TABLE inventory.general_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.general_details FORCE ROW LEVEL SECURITY;
CREATE POLICY general_details_tenant_isolation ON inventory.general_details
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE ON inventory.general_details TO resale_app, nocodb_tenant_group;
CREATE POLICY general_details_migrator_all ON inventory.general_details FOR ALL TO resale_migrator USING (true) WITH CHECK (true);
CREATE TRIGGER trg_general_details_category
  BEFORE INSERT OR UPDATE ON inventory.general_details
  FOR EACH ROW EXECUTE FUNCTION inventory.assert_item_category('general');

-- ============================================================================
-- 5. Media & Phone Pairing Tokens
-- ============================================================================
CREATE TABLE inventory.item_photos (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL DEFAULT core.effective_tenant_id(),
  item_id     UUID        NOT NULL,
  storage_key TEXT        NOT NULL CHECK (length(trim(storage_key)) > 0),
  mime_type   TEXT        NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  width_px    INTEGER     CHECK (width_px IS NULL OR width_px > 0),
  height_px   INTEGER     CHECK (height_px IS NULL OR height_px > 0),
  size_bytes  INTEGER     CHECK (size_bytes IS NULL OR size_bytes > 0),
  sort_order  INTEGER     NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  alt_tag     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, storage_key),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.item_photos OWNER TO resale_migrator;
CREATE INDEX idx_item_photos_tenant_item_sort ON inventory.item_photos (tenant_id, item_id, sort_order);
ALTER TABLE inventory.item_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.item_photos FORCE ROW LEVEL SECURITY;
CREATE POLICY item_photos_tenant_isolation ON inventory.item_photos
  FOR ALL TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON inventory.item_photos TO resale_app, nocodb_tenant_group;
CREATE POLICY item_photos_migrator_all ON inventory.item_photos FOR ALL TO resale_migrator USING (true) WITH CHECK (true);

CREATE TABLE inventory.phone_pairing_tokens (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID        NOT NULL DEFAULT core.effective_tenant_id(),
  item_id           UUID        NOT NULL,
  token_hash        TEXT        NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  status            TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL CHECK (expires_at > created_at),
  first_accessed_at TIMESTAMPTZ CHECK (first_accessed_at IS NULL OR first_accessed_at BETWEEN created_at AND expires_at),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.phone_pairing_tokens OWNER TO resale_migrator;
CREATE UNIQUE INDEX idx_ppt_tenant_item_active
  ON inventory.phone_pairing_tokens (tenant_id, item_id) WHERE status = 'active';
CREATE INDEX idx_ppt_expires_at ON inventory.phone_pairing_tokens (expires_at);
ALTER TABLE inventory.phone_pairing_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.phone_pairing_tokens FORCE ROW LEVEL SECURITY;
CREATE POLICY phone_pairing_tokens_tenant_isolation ON inventory.phone_pairing_tokens
  FOR ALL TO resale_app
  USING (tenant_id = core.effective_tenant_id())
  WITH CHECK (tenant_id = core.effective_tenant_id());
GRANT SELECT, INSERT, UPDATE ON inventory.phone_pairing_tokens TO resale_app;

-- ============================================================================
-- 6. Append-Only Price History (Trigger-Populated, Immutable)
-- ============================================================================
CREATE TABLE inventory.price_history (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID        NOT NULL,
  item_id        UUID        NOT NULL,
  field_name     TEXT        NOT NULL CHECK (field_name IN ('listing_price_cents','floor_price_cents','auto_accept_price_cents')),
  previous_cents INTEGER     CHECK (previous_cents IS NULL OR previous_cents >= 0),
  new_cents      INTEGER     CHECK (new_cents IS NULL OR new_cents >= 0),
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory.items(tenant_id, id) ON DELETE RESTRICT
);
ALTER TABLE inventory.price_history OWNER TO resale_migrator;
CREATE INDEX idx_price_history_tenant_item ON inventory.price_history (tenant_id, item_id, changed_at DESC);
ALTER TABLE inventory.price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.price_history FORCE ROW LEVEL SECURITY;

CREATE POLICY price_history_tenant_select ON inventory.price_history
  FOR SELECT TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

CREATE POLICY price_history_trigger_insert ON inventory.price_history
  FOR ALL TO resale_migrator
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON inventory.price_history TO resale_app, nocodb_tenant_group;

CREATE TRIGGER trg_price_history_immutable
  BEFORE UPDATE OR DELETE ON inventory.price_history
  FOR EACH ROW EXECUTE FUNCTION core.prevent_mutation();

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION inventory.fn_log_price_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, inventory
AS $$
BEGIN
  IF OLD.listing_price_cents IS DISTINCT FROM NEW.listing_price_cents THEN
    INSERT INTO inventory.price_history (tenant_id, item_id, field_name, previous_cents, new_cents)
    VALUES (NEW.tenant_id, NEW.id, 'listing_price_cents', OLD.listing_price_cents, NEW.listing_price_cents);
  END IF;
  IF OLD.floor_price_cents IS DISTINCT FROM NEW.floor_price_cents THEN
    INSERT INTO inventory.price_history (tenant_id, item_id, field_name, previous_cents, new_cents)
    VALUES (NEW.tenant_id, NEW.id, 'floor_price_cents', OLD.floor_price_cents, NEW.floor_price_cents);
  END IF;
  IF OLD.auto_accept_price_cents IS DISTINCT FROM NEW.auto_accept_price_cents THEN
    INSERT INTO inventory.price_history (tenant_id, item_id, field_name, previous_cents, new_cents)
    VALUES (NEW.tenant_id, NEW.id, 'auto_accept_price_cents', OLD.auto_accept_price_cents, NEW.auto_accept_price_cents);
  END IF;
  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION inventory.fn_log_price_history() OWNER TO resale_migrator;

CREATE TRIGGER trg_items_price_history
  AFTER UPDATE ON inventory.items
  FOR EACH ROW EXECUTE FUNCTION inventory.fn_log_price_history();

-- ============================================================================
-- 7. Transactional Outbox + LISTEN/NOTIFY Wakeup (Anti-Forgery)
-- ============================================================================
CREATE TABLE inventory.outbox_events (
  id             BIGSERIAL   PRIMARY KEY,
  tenant_id      UUID        NOT NULL REFERENCES core.tenants(id) ON DELETE RESTRICT,
  aggregate_type TEXT        NOT NULL DEFAULT 'item',
  aggregate_id   UUID        NOT NULL,
  event_type     TEXT        NOT NULL,
  payload        JSONB       NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE inventory.outbox_events OWNER TO resale_migrator;
CREATE INDEX idx_outbox_tenant_aggregate ON inventory.outbox_events (tenant_id, aggregate_id, id);
ALTER TABLE inventory.outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.outbox_events FORCE ROW LEVEL SECURITY;

CREATE POLICY outbox_tenant_select ON inventory.outbox_events
  FOR SELECT TO resale_app, nocodb_tenant_group
  USING (tenant_id = core.effective_tenant_id());

CREATE POLICY outbox_dispatcher_select ON inventory.outbox_events
  FOR SELECT TO resale_worker_dispatcher
  USING (true);

CREATE POLICY outbox_trigger_insert ON inventory.outbox_events
  FOR ALL TO resale_migrator
  USING (true)
  WITH CHECK (true);

-- Zero direct INSERT/UPDATE/DELETE for runtime roles (prevents forging domain events).
GRANT SELECT ON inventory.outbox_events TO resale_app, resale_worker_dispatcher, nocodb_tenant_group;

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION inventory.fn_emit_item_outbox()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, inventory
AS $$
DECLARE
  v_event_id BIGINT;
  v_changed  TEXT[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
    VALUES (
      NEW.tenant_id,
      NEW.id,
      'item.created',
      jsonb_build_object('item_id', NEW.id, 'category', NEW.category, 'status', NEW.status)
    )
    RETURNING id INTO v_event_id;
    PERFORM pg_notify('inventory_events', v_event_id::text);
    RETURN NEW;
  END IF;

  -- Status transitions
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'Listed' THEN
      INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
      VALUES (
        NEW.tenant_id, NEW.id, 'item.listed',
        jsonb_build_object(
          'item_id', NEW.id,
          'previous_status', OLD.status,
          'listing_price_cents', NEW.listing_price_cents,
          'floor_price_cents', NEW.floor_price_cents,
          'auto_accept_price_cents', NEW.auto_accept_price_cents
        )
      ) RETURNING id INTO v_event_id;
      PERFORM pg_notify('inventory_events', v_event_id::text);
    ELSIF NEW.status = 'Sale Pending' THEN
      INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
      VALUES (
        NEW.tenant_id, NEW.id, 'item.sale_pending',
        jsonb_build_object('item_id', NEW.id, 'previous_status', OLD.status)
      ) RETURNING id INTO v_event_id;
      PERFORM pg_notify('inventory_events', v_event_id::text);
    ELSIF NEW.status = 'Sold' THEN
      INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
      VALUES (
        NEW.tenant_id, NEW.id, 'item.sold',
        jsonb_build_object(
          'item_id', NEW.id,
          'sale_price_cents', NEW.sale_price_cents,
          'sale_platform', NEW.sale_platform,
          'sale_date', NEW.sale_date
        )
      ) RETURNING id INTO v_event_id;
      PERFORM pg_notify('inventory_events', v_event_id::text);
    ELSIF OLD.status IN ('Listed','Sale Pending')
          AND NEW.status IN ('Unlisted','Removed','Donated','Discarded') THEN
      INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
      VALUES (
        NEW.tenant_id, NEW.id, 'item.withdrawn',
        jsonb_build_object('item_id', NEW.id, 'previous_status', OLD.status, 'new_status', NEW.status)
      ) RETURNING id INTO v_event_id;
      PERFORM pg_notify('inventory_events', v_event_id::text);
    END IF;
  END IF;

  -- Price / negotiation bound changes
  IF OLD.listing_price_cents IS DISTINCT FROM NEW.listing_price_cents
     OR OLD.floor_price_cents IS DISTINCT FROM NEW.floor_price_cents
     OR OLD.auto_accept_price_cents IS DISTINCT FROM NEW.auto_accept_price_cents
     OR OLD.target_net_floor_cents IS DISTINCT FROM NEW.target_net_floor_cents THEN
    INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
    VALUES (
      NEW.tenant_id, NEW.id, 'item.price_bounds_changed',
      jsonb_build_object(
        'item_id', NEW.id,
        'old', jsonb_build_object(
          'listing_price_cents', OLD.listing_price_cents,
          'floor_price_cents', OLD.floor_price_cents,
          'auto_accept_price_cents', OLD.auto_accept_price_cents,
          'target_net_floor_cents', OLD.target_net_floor_cents
        ),
        'new', jsonb_build_object(
          'listing_price_cents', NEW.listing_price_cents,
          'floor_price_cents', NEW.floor_price_cents,
          'auto_accept_price_cents', NEW.auto_accept_price_cents,
          'target_net_floor_cents', NEW.target_net_floor_cents
        )
      )
    ) RETURNING id INTO v_event_id;
    PERFORM pg_notify('inventory_events', v_event_id::text);
  END IF;

  -- Detail edits while Listed
  IF NEW.status = 'Listed' AND OLD.status = 'Listed' THEN
    v_changed := ARRAY[]::TEXT[];
    IF OLD.title IS DISTINCT FROM NEW.title THEN v_changed := array_append(v_changed, 'title'); END IF;
    IF OLD.description IS DISTINCT FROM NEW.description THEN v_changed := array_append(v_changed, 'description'); END IF;
    IF OLD.weight_oz IS DISTINCT FROM NEW.weight_oz THEN v_changed := array_append(v_changed, 'weight_oz'); END IF;

    IF array_length(v_changed, 1) > 0 THEN
      INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
      VALUES (
        NEW.tenant_id, NEW.id, 'item.details_updated',
        jsonb_build_object('item_id', NEW.id, 'changed_fields', to_jsonb(v_changed))
      ) RETURNING id INTO v_event_id;
      PERFORM pg_notify('inventory_events', v_event_id::text);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION inventory.fn_emit_item_outbox() OWNER TO resale_migrator;

CREATE TRIGGER trg_items_outbox
  AFTER INSERT OR UPDATE ON inventory.items
  FOR EACH ROW EXECUTE FUNCTION inventory.fn_emit_item_outbox();

-- Photo deletion cleanup event
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION inventory.fn_emit_photo_deleted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, inventory
AS $$
DECLARE
  v_event_id BIGINT;
BEGIN
  INSERT INTO inventory.outbox_events (tenant_id, aggregate_type, aggregate_id, event_type, payload)
  VALUES (
    OLD.tenant_id, 'photo', OLD.item_id, 'item.photo_deleted',
    jsonb_build_object('item_id', OLD.item_id, 'photo_id', OLD.id, 'storage_key', OLD.storage_key)
  ) RETURNING id INTO v_event_id;
  PERFORM pg_notify('inventory_events', v_event_id::text);
  RETURN OLD;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION inventory.fn_emit_photo_deleted() OWNER TO resale_migrator;

CREATE TRIGGER trg_item_photos_deleted_outbox
  AFTER DELETE ON inventory.item_photos
  FOR EACH ROW EXECUTE FUNCTION inventory.fn_emit_photo_deleted();

-- Photo insert/reorder while parent item is Listed emits item.details_updated
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION inventory.fn_emit_photo_changed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, inventory
AS $$
DECLARE
  v_status   TEXT;
  v_event_id BIGINT;
BEGIN
  SELECT status INTO v_status
  FROM inventory.items
  WHERE tenant_id = NEW.tenant_id AND id = NEW.item_id;

  IF v_status = 'Listed' THEN
    INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
    VALUES (
      NEW.tenant_id, NEW.item_id, 'item.details_updated',
      jsonb_build_object('item_id', NEW.item_id, 'changed_fields', '["photos"]'::jsonb)
    ) RETURNING id INTO v_event_id;
    PERFORM pg_notify('inventory_events', v_event_id::text);
  END IF;
  RETURN NEW;
END;
$$;
-- +goose StatementEnd
ALTER FUNCTION inventory.fn_emit_photo_changed() OWNER TO resale_migrator;

CREATE TRIGGER trg_item_photos_changed_outbox
  AFTER INSERT OR UPDATE ON inventory.item_photos
  FOR EACH ROW EXECUTE FUNCTION inventory.fn_emit_photo_changed();

-- ============================================================================
-- 8. Human-Friendly Read-Only USD View (security_invoker = true!)
-- ============================================================================
CREATE VIEW inventory.items_usd_view
  WITH (security_invoker = true) AS
SELECT
  i.id,
  i.tenant_id,
  i.internal_sku,
  i.category,
  i.title,
  i.status,
  l.code AS location_code,
  ROUND(i.acquisition_cost_cents / 100.0, 2)  AS acquisition_cost_usd,
  ROUND(i.listing_price_cents / 100.0, 2)     AS listing_price_usd,
  ROUND(i.floor_price_cents / 100.0, 2)       AS floor_price_usd,
  ROUND(i.auto_accept_price_cents / 100.0, 2) AS auto_accept_price_usd,
  ROUND(i.target_net_floor_cents / 100.0, 2)  AS target_net_floor_usd,
  ROUND(i.sale_price_cents / 100.0, 2)        AS sale_price_usd,
  CASE
    WHEN i.listing_price_cents IS NOT NULL
    THEN ROUND((i.listing_price_cents - i.acquisition_cost_cents) / 100.0, 2)
    ELSE NULL
  END AS estimated_gross_margin_usd,
  i.sale_platform,
  i.sale_date,
  i.created_at,
  i.updated_at
FROM inventory.items i
LEFT JOIN inventory.locations l
  ON l.tenant_id = i.tenant_id AND l.id = i.location_id;

ALTER VIEW inventory.items_usd_view OWNER TO resale_migrator;
GRANT SELECT ON inventory.items_usd_view TO resale_app, nocodb_tenant_group;

-- +goose Down
DROP SCHEMA IF EXISTS inventory CASCADE;
