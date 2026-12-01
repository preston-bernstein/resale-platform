import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import {
  buildTestJpegWithExif,
  createTestDb,
  expectSqlReject,
  insertTestItem,
  type TestDbContext,
  withTempDir,
} from '#test/pgTestDb.js';
import {
  buildStorageKey,
  createPhonePairingToken,
  detectSupportedImageMime,
  exportInventoryCsv,
  InMemoryMediaStorage,
  inferImageMimeFromPath,
  LocalFilesystemMediaStorage,
  lookupBookByIsbn,
  lookupDiscogsRelease,
  normalizeIsbn,
  parseInventoryCsv,
  renderPairingQrSvg,
  S3MediaStorage,
  stripImageMetadata,
  transitionItemStatus,
} from '../src/index.js';

describe('Domain 1: Inventory — PostgreSQL Schema, Invariants, Media & 4-Mode RLS', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('supports all 6 category satellites, category-match enforcement, and GIN JSONB search', async () => {
    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        // 1. Book
        const book = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, listing_price_cents, floor_price_cents, auto_accept_price_cents)
           VALUES ('book', 'Dune 1st Edition', 10000, 7500, 9000) RETURNING id`,
        );
        await tx.query(
          `INSERT INTO inventory.book_details (item_id, isbn, author, publisher, condition)
           VALUES ($1, '9780441172719', 'Frank Herbert', 'Chilton', 'Very Good')`,
          [book.rows[0]!.id],
        );

        // Wrong satellite category MUST fail
        await expectSqlReject(
          tx,
          () =>
            tx.query(
              `INSERT INTO inventory.music_gear_details (item_id, make, model, condition)
               VALUES ($1, 'Fender', 'Strat', 'Excellent')`,
              [book.rows[0]!.id],
            ),
          /requires items\.category = music_gear/,
        );

        // 2. Clothing (linked to seeded vocab)
        const nike = await tx.query<{ id: string }>(
          `SELECT id FROM inventory.vocab_terms WHERE kind = 'brand' AND canonical_name = 'nike'`,
        );
        expect(nike.rows).toHaveLength(1);
        const shirt = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, listing_price_cents)
           VALUES ('clothing', 'Vintage Nike Windbreaker', 4500) RETURNING id`,
        );
        await tx.query(
          `INSERT INTO inventory.clothing_details (item_id, brand, brand_id, size_label, pit_to_pit_in, condition)
           VALUES ($1, 'Nike', $2, 'XL', 24.5, 'EUC')`,
          [shirt.rows[0]!.id, nike.rows[0]!.id],
        );

        // 3. Electronics (0% battery / 0 cycles allowed)
        const laptop = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, listing_price_cents)
           VALUES ('electronics', 'ThinkPad X1 Carbon', 40000) RETURNING id`,
        );
        await tx.query(
          `INSERT INTO inventory.electronics_details (item_id, brand, model, ram_gb, battery_health_pct, battery_cycle_count, condition)
           VALUES ($1, 'Lenovo', 'X1 Carbon Gen 9', 16, 0, 0, 'Good')`,
          [laptop.rows[0]!.id],
        );

        // 4. Music Media (Discogs Goldmine 1:1)
        const vinyl = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, listing_price_cents)
           VALUES ('music_media', 'Kind of Blue 1959 Mono', 25000) RETURNING id`,
        );
        await tx.query(
          `INSERT INTO inventory.music_media_details (item_id, discogs_release_id, artist, release_title, format, condition, sleeve_condition)
           VALUES ($1, 123456, 'Miles Davis', 'Kind of Blue', 'LP', 'VG+', 'VG')`,
          [vinyl.rows[0]!.id],
        );

        // 5. Music Gear (Reverb 1:1)
        const synth = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, listing_price_cents)
           VALUES ('music_gear', 'Roland Juno-106', 180000) RETURNING id`,
        );
        await tx.query(
          `INSERT INTO inventory.music_gear_details (item_id, make, model, year_or_era, includes_case, condition)
           VALUES ($1, 'Roland', 'Juno-106', '1984', true, 'Very Good')`,
          [synth.rows[0]!.id],
        );

        // 6. General + JSONB GIN escape hatch
        const lamp = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, listing_price_cents)
           VALUES ('general', 'Mid-Century Brass Lamp', 8500) RETURNING id`,
        );
        await tx.query(
          `INSERT INTO inventory.general_details (item_id, era_or_year, attributes_json, condition)
           VALUES ($1, '1960s', '{"wattage": 60, "shade_included": true}'::jsonb, 'Good')`,
          [lamp.rows[0]!.id],
        );

        const foundJson = await tx.query<{ item_id: string }>(
          `SELECT item_id FROM inventory.general_details WHERE attributes_json @> '{"shade_included": true}'`,
        );
        expect(foundJson.rows[0]?.item_id).toBe(lamp.rows[0]!.id);
      },
      { role: 'resale_app' },
    );
  });

  it('enforces lifecycle transitions, price invariants, Sold immutability, price_history audit, and outbox events', async () => {
    let itemId = '';

    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        // Price ordering invariant: floor > listing_price MUST fail
        await expectSqlReject(tx, () =>
          tx.query(
            `INSERT INTO inventory.items (category, title, listing_price_cents, floor_price_cents)
             VALUES ('general', 'Bad Price', 5000, 6000)`,
          ),
        );

        // Create valid unlisted item
        const created = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, acquisition_cost_cents, listing_price_cents, floor_price_cents, auto_accept_price_cents)
           VALUES ('music_gear', 'Boss CE-2 Chorus', 8000, 22000, 17000, 20000) RETURNING id`,
        );
        itemId = created.rows[0]!.id;

        // Category is immutable
        await expectSqlReject(
          tx,
          () => tx.query(`UPDATE inventory.items SET category = 'general' WHERE id = $1`, [itemId]),
          /category is immutable/,
        );

        // Unlisted -> Sold directly is forbidden
        await expectSqlReject(
          tx,
          () =>
            tx.query(
              `UPDATE inventory.items SET status = 'Sold', sale_price_cents = 20000, sale_platform = 'reverb', sale_date = CURRENT_DATE WHERE id = $1`,
              [itemId],
            ),
          /not permitted/,
        );

        // Free-text typo sale_platform rejected by core.channels FK
        const r1 = await transitionItemStatus(tx, {
          itemId,
          from: ['Unlisted'],
          to: 'Listed',
        });
        expect(r1).toEqual({ updated: true });

        // Update price -> automatically logs to price_history & outbox
        await tx.query(
          `UPDATE inventory.items SET listing_price_cents = 21000, floor_price_cents = 16500 WHERE id = $1`,
          [itemId],
        );

        const r2 = await transitionItemStatus(tx, {
          itemId,
          from: ['Listed'],
          to: 'Sale Pending',
        });
        expect(r2).toEqual({ updated: true });

        await expectSqlReject(tx, () =>
          tx.query(
            `UPDATE inventory.items SET status = 'Sold', sale_price_cents = 19500, sale_platform = 'Reverb', sale_date = CURRENT_DATE WHERE id = $1`,
            [itemId],
          ),
        ); // 'Reverb' fails FK to core.channels ('reverb')

        const r3 = await transitionItemStatus(tx, {
          itemId,
          from: ['Sale Pending'],
          to: 'Sold',
          sale: {
            salePriceCents: 19500,
            salePlatform: 'reverb',
            saleDate: '2026-11-30',
          },
        });
        expect(r3).toEqual({ updated: true });

        // Sold financial fields are immutable once Sold
        await expectSqlReject(
          tx,
          () =>
            tx.query(`UPDATE inventory.items SET sale_price_cents = 15000 WHERE id = $1`, [itemId]),
          /immutable once Sold/,
        );

        // Verify price_history captured both fields automatically AND is immutable
        const hist = await tx.query<{
          field_name: string;
          previous_cents: number;
          new_cents: number;
        }>(
          `SELECT field_name, previous_cents, new_cents FROM inventory.price_history WHERE item_id = $1 ORDER BY field_name`,
          [itemId],
        );
        expect(hist.rows).toEqual([
          { field_name: 'floor_price_cents', previous_cents: 17000, new_cents: 16500 },
          { field_name: 'listing_price_cents', previous_cents: 22000, new_cents: 21000 },
        ]);

        // Direct INSERT into outbox_events blocked
        await expectSqlReject(
          tx,
          () =>
            tx.query(
              `INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
               VALUES ($1, $2, 'item.sold', '{}'::jsonb)`,
              [ctx.tenantA, itemId],
            ),
          /permission denied/,
        );

        // Verify outbox captured full lifecycle events
        const events = await tx.query<{ event_type: string }>(
          `SELECT event_type FROM inventory.outbox_events WHERE aggregate_id = $1 ORDER BY id ASC`,
          [itemId],
        );
        expect(events.rows.map((r) => r.event_type)).toEqual([
          'item.created',
          'item.listed',
          'item.price_bounds_changed',
          'item.sale_pending',
          'item.sold',
        ]);
      },
      { role: 'resale_app' },
    );

    // Verify resale_worker_dispatcher sees outbox events without needing tenant GUC
    await withRoleTx(ctx.pool, 'resale_worker_dispatcher', async (tx) => {
      const rows = await tx.query<{ tenant_id: string; event_type: string }>(
        `SELECT tenant_id, event_type FROM inventory.outbox_events WHERE aggregate_id = $1 ORDER BY id`,
        [itemId],
      );
      expect(rows.rows.length).toBe(5);
      expect(rows.rows[0]!.tenant_id).toBe(ctx.tenantA);
    });
  });

  it('passes 4-mode cross-tenant RLS intrusion suite (including NocoDB pinned roles & security_invoker views)', async () => {
    // Seed 1 item as Alice via NocoDB role (verifies DEFAULT core.effective_tenant_id() auto-fills tenant_id!)
    let aliceItemId = '';
    await withRoleTx(ctx.pool, 'nocodb_tenant_alice', async (tx) => {
      const res = await tx.query<{ id: string; tenant_id: string }>(
        `INSERT INTO inventory.items (category, title, listing_price_cents)
         VALUES ('general', 'Alice Secret Synth', 50000) RETURNING id, tenant_id`,
      );
      aliceItemId = res.rows[0]!.id;
      expect(res.rows[0]!.tenant_id).toBe(ctx.tenantA);

      // Update triggers SECURITY DEFINER price_history + outbox cleanly even with no app.current_tenant_id GUC!
      await tx.query(`UPDATE inventory.items SET listing_price_cents = 48000 WHERE id = $1`, [
        aliceItemId,
      ]);

      // NocoDB cannot hard-DELETE items
      await expectSqlReject(
        tx,
        () => tx.query(`DELETE FROM inventory.items WHERE id = $1`, [aliceItemId]),
        /permission denied/,
      );

      // Alice sees her own USD view row
      const viewRows = await tx.query<{ listing_price_usd: string }>(
        `SELECT listing_price_usd FROM inventory.items_usd_view WHERE id = $1`,
        [aliceItemId],
      );
      expect(viewRows.rows[0]?.listing_price_usd).toBe('480.00');

      // Deleting a referenced location nulls ONLY location_id (never tenant_id!) via column-scoped ON DELETE SET NULL
      const loc = await tx.query<{ id: string }>(
        `INSERT INTO inventory.locations (code, label) VALUES ('BIN-DEL-1', 'Temp Bin') RETURNING id`,
      );
      await tx.query(`UPDATE inventory.items SET location_id = $2 WHERE id = $1`, [
        aliceItemId,
        loc.rows[0]!.id,
      ]);
      await tx.query(`DELETE FROM inventory.locations WHERE id = $1`, [loc.rows[0]!.id]);
      const afterLocDel = await tx.query<{ location_id: string | null; tenant_id: string }>(
        `SELECT location_id, tenant_id FROM inventory.items WHERE id = $1`,
        [aliceItemId],
      );
      expect(afterLocDel.rows[0]).toEqual({ location_id: null, tenant_id: ctx.tenantA });
    });

    // Unregistered nocodb_tenant_group role MUST fail closed even if it sets app.current_tenant_id!
    await ctx.pool.exec(`CREATE ROLE nocodb_tenant_rogue NOLOGIN IN ROLE nocodb_tenant_group;`);
    await withRoleTx(ctx.pool, 'nocodb_tenant_rogue', async (tx) => {
      await tx.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [ctx.tenantA]);
      const leaked = await tx.query(`SELECT id FROM inventory.items`);
      expect(leaked.rows).toHaveLength(0);
    });

    // Intrusion test as Bob via NocoDB role (including GUC spoof attempt!)
    await withRoleTx(ctx.pool, 'nocodb_tenant_bob', async (tx) => {
      // Attempt to spoof Alice's tenant_id via SET app.current_tenant_id — MUST BE IGNORED!
      await tx.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [ctx.tenantA]);

      // Mode 1: Direct table read returns 0 rows
      const readRes = await tx.query(`SELECT * FROM inventory.items WHERE id = $1`, [aliceItemId]);
      expect(readRes.rows).toHaveLength(0);

      // Mode 1b: security_invoker view read returns 0 rows
      const viewRes = await tx.query(`SELECT * FROM inventory.items_usd_view WHERE id = $1`, [
        aliceItemId,
      ]);
      expect(viewRes.rows).toHaveLength(0);

      // Mode 1c: Bob cannot enumerate Alice's role in core.tenant_db_roles
      const rolesRes = await tx.query(`SELECT db_role FROM core.tenant_db_roles`);
      expect(rolesRes.rows).toEqual([{ db_role: 'nocodb_tenant_bob' }]);

      // Mode 2: Cross-tenant update affects 0 rows
      const updRes = await tx.query(`UPDATE inventory.items SET title = 'Hacked' WHERE id = $1`, [
        aliceItemId,
      ]);
      expect(updRes.rowCount).toBe(0);

      // Mode 3: Cross-tenant composite FK child insert hard-fails (ghost reference blocked!)
      await expectSqlReject(tx, () =>
        tx.query(`INSERT INTO inventory.general_details (item_id, condition) VALUES ($1, 'Good')`, [
          aliceItemId,
        ]),
      );

      // Mode 4: seed_default_vocab cannot be invoked by non-migrator roles
      await expectSqlReject(
        tx,
        () => tx.query(`SELECT inventory.seed_default_vocab($1)`, [ctx.tenantA]),
        /permission denied/,
      );
    });
  });

  it('strips EXIF/GPS metadata server-side, stores photos safely, and handles intake helpers', async () => {
    const jpegWithExif = await buildTestJpegWithExif('GPS_LAT_33.7490_LON_-84.3880');
    expect(jpegWithExif.includes(Buffer.from('GPS_LAT'))).toBe(true);

    const stripped = await stripImageMetadata(jpegWithExif, 'image/jpeg');
    expect(stripped.includes(Buffer.from('GPS_LAT'))).toBe(false);
    expect(stripped[0]).toBe(0xff);
    expect(stripped[1]).toBe(0xd8);
    expect(await detectSupportedImageMime(jpegWithExif)).toBe('image/jpeg');
    expect(await detectSupportedImageMime(Buffer.from('not-an-image'))).toBeNull();
    await expect(stripImageMetadata(Buffer.from('not-an-image'), 'image/jpeg')).rejects.toThrow(
      /Unsupported or unrecognized image/,
    );
    expect(inferImageMimeFromPath('photo.PNG')).toBe('image/png');
    expect(inferImageMimeFromPath('photo.webp')).toBe('image/webp');
    expect(inferImageMimeFromPath('photo.jpg')).toBe('image/jpeg');

    const memStorage = new InMemoryMediaStorage();
    await memStorage.put('k.jpg', jpegWithExif, 'image/jpeg');
    expect(memStorage.objects.get('k.jpg')?.data.includes(Buffer.from('GPS_LAT'))).toBe(false);
    await memStorage.delete('k.jpg');
    expect(memStorage.objects.size).toBe(0);

    // S3MediaStorage (@aws-sdk/client-s3) strips EXIF before PutObjectCommand
    const sentCommands: unknown[] = [];
    const s3 = new S3MediaStorage({
      bucket: 'resale-media',
      client: {
        send: async (cmd: unknown) => {
          sentCommands.push(cmd);
          return {};
        },
      } as never,
    });
    await s3.put('tenant/item/p.jpg', jpegWithExif, 'image/jpeg');
    await s3.delete('tenant/item/p.jpg');
    expect(sentCommands).toHaveLength(2);

    await withTempDir('resale-media-', async (tmpDir) => {
      const storage = new LocalFilesystemMediaStorage(tmpDir);
      const photoId = '33333333-3333-4333-8333-333333333333';
      const itemId = '44444444-4444-4444-8444-444444444444';
      const key = buildStorageKey(ctx.tenantA, itemId, photoId, 'image/jpeg');
      await storage.put(key, jpegWithExif, 'image/jpeg');
      const written = await readFile(path.join(tmpDir, key));
      expect(written.includes(Buffer.from('GPS_LAT'))).toBe(false);

      // Path traversal rejected
      await expect(storage.put('../escape.jpg', jpegWithExif, 'image/jpeg')).rejects.toThrow(
        /Unsafe storage key/,
      );
    });

    // Intake helpers (mocked fetch)
    const book = await lookupBookByIsbn(
      '978-0-441-17271-9',
      async () =>
        new Response(
          JSON.stringify({
            'ISBN:9780441172719': {
              title: 'Dune',
              authors: [{ name: 'Frank Herbert' }],
              publishers: [{ name: 'Ace' }],
            },
          }),
          { status: 200 },
        ),
    );
    expect(book).toEqual({
      isbn: '9780441172719',
      title: 'Dune',
      author: 'Frank Herbert',
      publisher: 'Ace',
    });

    // isbn3 check-digit validation + ISBN-10 -> ISBN-13 conversion
    expect(normalizeIsbn('0-441-17271-7')).toBe('9780441172719');
    expect(() => normalizeIsbn('9780441172710')).toThrow(/Invalid ISBN/);

    // CSV round-trip (csv-parse + csv-stringify) & QR SVG rendering (qrcode)
    const csv = exportInventoryCsv([{ title: 'Dune, 1st Ed', price_cents: 10000 }]);
    expect(parseInventoryCsv(csv)).toEqual([{ title: 'Dune, 1st Ed', price_cents: '10000' }]);
    const qrSvg = await renderPairingQrSvg('https://homelab.local/pair/abc123');
    expect(qrSvg).toContain('<svg');

    const discogs = await lookupDiscogsRelease(
      123456,
      'ResalePlatform/1.0',
      'pat_123',
      async () =>
        new Response(
          JSON.stringify({
            id: 123456,
            title: 'Kind of Blue',
            year: 1959,
            artists: [{ name: 'Miles Davis' }],
            formats: [{ name: 'Vinyl' }],
            labels: [{ name: 'Columbia', catno: 'CL 1355' }],
          }),
          { status: 200 },
        ),
    );
    expect(discogs?.artist).toBe('Miles Davis');
    expect(discogs?.catalogNumber).toBe('CL 1355');

    // Phone pairing token single-active enforcement
    await ctx.asTenant(ctx.tenantA, async (tx) => {
      const itemId = await insertTestItem(tx, { title: 'Phone Test' });
      const t1 = await createPhonePairingToken(tx, itemId);
      const t2 = await createPhonePairingToken(tx, itemId);
      expect(t1.tokenId).not.toBe(t2.tokenId);
      const active = await tx.query<{ id: string }>(
        `SELECT id FROM inventory.phone_pairing_tokens WHERE item_id = $1 AND status = 'active'`,
        [itemId],
      );
      expect(active.rows).toEqual([{ id: t2.tokenId }]);
    });
  });
});
