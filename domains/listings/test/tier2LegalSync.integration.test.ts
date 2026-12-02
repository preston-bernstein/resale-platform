import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { createTestDb, insertTestItem, type TestDbContext } from '#test/pgTestDb.js';
import {
  exportInventoryCsv,
  ingestSaleNotificationEmail,
  parseSaleNotificationEmail,
} from '../src/index.js';

describe('Domain 2: Tier-2 Legal Pathways — Email-to-Event Sale Sync & Official CSV Exports', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('parses sale emails from Poshmark, Mercari, Depop, and ignores marketing mail', () => {
    const posh = parseSaleNotificationEmail({
      from: 'orders@poshmark.com',
      subject: 'Congrats! Your item sold: "Patagonia Better Sweater"',
      text: 'You made a sale! Order #PM-98765 for $68.00.',
      receivedAt: '2026-12-02T14:00:00Z',
    });
    expect(posh).toMatchObject({
      channel: 'poshmark',
      itemTitleHint: 'Patagonia Better Sweater',
      salePriceCents: 6800,
      externalOrderRef: 'PM-98765',
      saleDate: '2026-12-02',
    });

    const merc = parseSaleNotificationEmail({
      from: 'no-reply@mercari.com',
      subject: 'Your item sold on Mercari!',
      text: 'Item: Sony Walkman WM-D6C\nSold for $245.50\nOrder ID: m123456',
    });
    expect(merc).toMatchObject({
      channel: 'mercari',
      itemTitleHint: 'Sony Walkman WM-D6C',
      salePriceCents: 24550,
      externalOrderRef: 'm123456',
    });

    const promo = parseSaleNotificationEmail({
      from: 'news@poshmark.com',
      subject: '5 people liked your closet today!',
      text: 'Share your listings to get more eyes.',
    });
    expect(promo).toBeNull();

    // Spoofed sender domains MUST be rejected
    expect(
      parseSaleNotificationEmail({
        from: 'orders@poshmark.com.evil.test',
        subject: 'Congrats! Your item sold: "Jacket"',
        text: 'Order #1 for $50.00',
      }),
    ).toBeNull();
    expect(
      parseSaleNotificationEmail({
        from: 'orders@evilposhmark.com',
        subject: 'Congrats! Your item sold: "Jacket"',
        text: 'Order #1 for $50.00',
      }),
    ).toBeNull();
  });

  it('matches an unambiguous sale email, marks Sold, queues Tier-1 delist, and refuses ambiguous matches', async () => {
    const alerts = new InMemoryAlertSink();
    const itemId = await ctx.asTenant(ctx.tenantA, async (tx) => {
      const id = await insertTestItem(tx, {
        category: 'clothing',
        title: 'Patagonia Better Sweater Quarter Zip',
        status: 'Listed',
        listingPriceCents: 7500,
      });
      await tx.query(
        `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
         VALUES ($1, 'ebay', 'api', 'active'), ($1, 'mercari', 'assisted', 'active')`,
        [id],
      );
      return id;
    });

    const res = await ctx.asTenant(ctx.tenantA, (tx) =>
      ingestSaleNotificationEmail(tx, {
        messageId: '<msg-posh-1@poshmark.com>',
        from: 'orders@poshmark.com',
        subject: 'Congrats! Your item sold: "Patagonia Better Sweater Quarter Zip"',
        text: 'Order #PM-44112 sold for $72.00.',
        receivedAt: '2026-12-02T15:00:00Z',
        alertSink: alerts,
      }),
    );

    expect(res.status).toBe('sold_and_fanned_out');
    expect(res.matchedItemId).toBe(itemId);
    expect(res.fanout?.apiDelistQueued).toBe(1);
    expect(res.fanout?.assistedDelistTasks).toBe(1);
    expect(alerts.messages).toHaveLength(1);

    // Ambiguous title match across 2 listed items MUST NOT auto-sell either one
    await ctx.asTenant(ctx.tenantA, async (tx) => {
      await insertTestItem(tx, {
        title: 'Vintage Levi 501 Jeans Size 32',
        status: 'Listed',
        listingPriceCents: 5000,
      });
      await insertTestItem(tx, {
        title: 'Vintage Levi 501 Jeans Size 34',
        status: 'Listed',
        listingPriceCents: 5000,
      });
    });
    const ambig = await ctx.asTenant(ctx.tenantA, (tx) =>
      ingestSaleNotificationEmail(tx, {
        messageId: '<msg-depop-2@depop.com>',
        from: 'sold@depop.com',
        subject: 'You made a sale: "Vintage Levi 501 Jeans"',
        text: 'Order #DP-77 for $48.00',
        alertSink: alerts,
      }),
    );
    expect(ambig.status).toBe('ambiguous');
    expect(ambig.candidateItemIds).toHaveLength(2);
  });

  it('exports generic, Poshmark Bulk, and FB Commerce CSVs with formula-injection neutralization', async () => {
    await ctx.asTenant(ctx.tenantA, async (tx) => {
      await insertTestItem(tx, {
        category: 'clothing',
        title: '=HYPERLINK("http://evil.local","Wool Coat")',
        status: 'Unlisted',
        listingPriceCents: 10000,
      });
    });

    const poshCsv = await ctx.asTenant(ctx.tenantA, (tx) =>
      exportInventoryCsv(tx, { format: 'poshmark', status: 'Unlisted' }),
    );
    expect(poshCsv.filename).toBe('resale-poshmark.csv');
    expect(poshCsv.rowCount).toBe(1);
    expect(poshCsv.csv).toContain('Title,Description,Category');
    expect(poshCsv.csv).toContain("'=HYPERLINK");

    const fbCsv = await ctx.asTenant(ctx.tenantA, (tx) =>
      exportInventoryCsv(tx, { format: 'fb_commerce', status: 'all' }),
    );
    expect(fbCsv.filename).toBe('resale-fb_commerce.csv');
    expect(fbCsv.csv).toContain('100.00 USD');

    const genericCsv = await ctx.asTenant(ctx.tenantA, (tx) =>
      exportInventoryCsv(tx, { format: 'generic' }),
    );
    expect(genericCsv.filename).toBe('resale-generic.csv');
    expect(genericCsv.csv).toContain('sku,title,description,category');
    expect(genericCsv.csv).toContain("'=HYPERLINK");

    const alerts = new InMemoryAlertSink();
    const ignored = await ctx.asTenant(ctx.tenantA, (tx) =>
      ingestSaleNotificationEmail(tx, {
        messageId: 'promo-1',
        from: 'promo@poshmark.com',
        subject: 'Weekend deals',
        text: 'Shop now',
        alertSink: alerts,
      }),
    );
    expect(ignored.status).toBe('ignored_not_sale');

    const unmatched = await ctx.asTenant(ctx.tenantA, (tx) =>
      ingestSaleNotificationEmail(tx, {
        messageId: 'unmatched-1',
        from: 'orders@mercari.com',
        subject: 'Your item sold: "Nonexistent Mystery Item"',
        text: 'Sold for $19.99',
        alertSink: alerts,
      }),
    );
    expect(unmatched.status).toBe('unmatched');
  });
});
