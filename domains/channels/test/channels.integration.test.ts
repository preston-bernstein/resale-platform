import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/crypto.js';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import {
  assertConnectionAllowed,
  assertPoshmarkRelistAllowed,
  assertPoshmarkShareAllowed,
  ChannelCooldownError,
  ConnectorAuthRevokedError,
  ConnectorGatingError,
  ConnectorRateLimitedError,
  createChannelRegistry,
  createDiscogsAdapter,
  createEbayAdapter,
  createEtsyAdapter,
  createOAuth2RefreshFn,
  createPkcePair,
  createReverbAdapter,
  ingestVerifiedWebhook,
  OAuthCredentialManager,
  recordCircuitFailure,
  recordCircuitSuccess,
  recordPacingEvent,
} from '../src/index.js';

const KEY_V1 = '1111111111111111111111111111111111111111111111111111111111111111';
const KEY_V2 = '2222222222222222222222222222222222222222222222222222222222222222';

describe('Domain 4: Channels — Envelope Crypto, OAuth Storm, Verified Webhooks, Resilience & Adapters', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('protects credentials via envelope encryption, KEK rotation, singleflight+CAS refresh storm, and invalid_grant recovery', async () => {
    const alerts = new InMemoryAlertSink();
    let connId = '';

    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        connId = (
          await tx.query<{ id: string }>(
            `INSERT INTO channels.connections (channel, environment, execution_mode, status)
             VALUES ('etsy', 'draft_only', 'api', 'active') RETURNING id`,
          )
        ).rows[0]!.id;
      },
      { role: 'resale_app' },
    );

    const ringV1 = createKeyRing({ 1: KEY_V1 }, 1);
    const mgrV1 = new OAuthCredentialManager(ctx.pool, ringV1, alerts);

    // Store token expiring in 5 minutes (inside the 12-min / 80% refresh-ahead window!)
    await mgrV1.storeCredentials({
      tenantId: ctx.tenantA,
      connectionId: connId,
      authScheme: 'oauth2_pkce',
      payload: { accessToken: 'old_access', refreshToken: 'ref_1' },
      accessExpiresAt: new Date(Date.now() + 5 * 60_000),
    });

    // NocoDB, dispatcher, and webhook_ingestor have ZERO access to channels.credentials!
    for (const forbiddenRole of [
      'nocodb_tenant_alice',
      'resale_worker_dispatcher',
      'webhook_ingestor',
    ]) {
      await withRoleTx(ctx.pool, forbiddenRole, async (tx) => {
        await expectSqlReject(
          tx,
          () => tx.query(`SELECT * FROM channels.credentials`),
          /permission denied/,
        );
      });
    }

    // Fire 10 CONCURRENT getValidAccessToken calls -> singleflight MUST collapse to EXACTLY 1 refresh!
    let refreshCalls = 0;
    const tokens = await Promise.all(
      Array.from({ length: 10 }, () =>
        mgrV1.getValidAccessToken({
          tenantId: ctx.tenantA,
          connectionId: connId,
          channel: 'etsy',
          refreshFn: async (rt) => {
            refreshCalls++;
            expect(rt).toBe('ref_1');
            await new Promise((r) => setTimeout(r, 25));
            return {
              accessToken: 'fresh_access_v2',
              refreshToken: 'ref_2',
              expiresInSeconds: 3600,
            };
          },
        }),
      ),
    );
    expect(refreshCalls).toBe(1);
    expect(new Set(tokens)).toEqual(new Set(['fresh_access_v2']));

    // Zero-downtime Master Key (KEK) rotation from v1 -> v2
    const ringV2 = createKeyRing({ 1: KEY_V1, 2: KEY_V2 }, 2);
    const mgrV2 = new OAuthCredentialManager(ctx.pool, ringV2, alerts);
    const rotatedCount = await mgrV2.rotateTenantDeks(ctx.tenantA);
    expect(rotatedCount).toBe(1);

    // Decryption now works even after dropping KEY_V1!
    const ringOnlyV2 = createKeyRing({ 2: KEY_V2 }, 2);
    const mgrOnlyV2 = new OAuthCredentialManager(ctx.pool, ringOnlyV2, alerts);
    const readAfterRotate = await mgrOnlyV2.getValidAccessToken({
      tenantId: ctx.tenantA,
      connectionId: connId,
      channel: 'etsy',
    });
    expect(readAfterRotate).toBe('fresh_access_v2');

    // Graceful invalid_grant flips connection to action_required & fires ntfy alert
    await expect(
      mgrOnlyV2.getValidAccessToken({
        tenantId: ctx.tenantA,
        connectionId: connId,
        channel: 'etsy',
        refreshAheadSeconds: 99999,
        refreshFn: async () => {
          throw new Error('OAuth 400 invalid_grant: token family revoked');
        },
      }),
    ).rejects.toThrow(ConnectorAuthRevokedError);

    expect(alerts.messages).toHaveLength(1);
    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        const st = await tx.query<{ status: string }>(
          `SELECT status FROM channels.connections WHERE id = $1`,
          [connId],
        );
        expect(st.rows[0]!.status).toBe('action_required');
      },
      { role: 'resale_app' },
    );
  });

  it('verifies eBay ECDSA & Reverb HMAC webhooks under least-privilege webhook_ingestor, blocks tampering & replays, and deduplicates', async () => {
    const ebayPathToken = 'ebay_secret_route_token_1234567890';
    const reverbPathToken = 'reverb_secret_route_token_0987654321';
    const reverbSecret = 'whsec_reverb_super_secret';

    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        const ebayConn = (
          await tx.query<{ id: string }>(
            `INSERT INTO channels.connections (channel, environment, execution_mode, status)
             VALUES ('ebay', 'sandbox', 'api', 'active') RETURNING id`,
          )
        ).rows[0]!.id;
        const revConn = (
          await tx.query<{ id: string }>(
            `INSERT INTO channels.connections (channel, environment, execution_mode, status)
             VALUES ('reverb', 'sandbox', 'api', 'active') RETURNING id`,
          )
        ).rows[0]!.id;

        await tx.query(
          `INSERT INTO channels.webhook_endpoints (connection_id, channel, path_token)
           VALUES ($1, 'ebay', $2)`,
          [ebayConn, ebayPathToken],
        );
        await tx.query(
          `INSERT INTO channels.webhook_endpoints (connection_id, channel, path_token, verification_secret)
           VALUES ($1, 'reverb', $2, $3)`,
          [revConn, reverbPathToken, reverbSecret],
        );
      },
      { role: 'resale_app' },
    );

    // 1. Real ECDSA keypair for eBay x-ebay-signature verification
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });
    const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

    const ebayRawBody = Buffer.from(
      JSON.stringify({
        metadata: { topic: 'ORDER_CONFIRMED' },
        notification: { notificationId: 'evt-ebay-1', publishDate: new Date().toISOString() },
      }),
    );
    const signer = crypto.createSign('SHA256');
    signer.update(ebayRawBody);
    signer.end();
    const sigBase64 = signer.sign(privateKey).toString('base64');
    const ebayHeader = Buffer.from(
      JSON.stringify({ alg: 'ecdsa', kid: 'kid-1', signature: sigBase64, digest: 'SHA256' }),
    ).toString('base64');

    const okRes = await ingestVerifiedWebhook({
      pool: ctx.pool,
      channel: 'ebay',
      pathToken: ebayPathToken,
      rawBody: ebayRawBody,
      signatureHeader: ebayHeader,
      resolveEbayPublicKey: async () => pubPem,
    });
    expect(okRes).toEqual({ httpStatus: 202, deduplicated: false });

    // Duplicate delivery -> 202 + deduplicated: true
    const dupRes = await ingestVerifiedWebhook({
      pool: ctx.pool,
      channel: 'ebay',
      pathToken: ebayPathToken,
      rawBody: ebayRawBody,
      signatureHeader: ebayHeader,
      resolveEbayPublicKey: async () => pubPem,
    });
    expect(dupRes).toEqual({ httpStatus: 202, deduplicated: true });

    // Tampered body -> 401
    const tampered = await ingestVerifiedWebhook({
      pool: ctx.pool,
      channel: 'ebay',
      pathToken: ebayPathToken,
      rawBody: Buffer.from(`${ebayRawBody.toString('utf8')} `),
      signatureHeader: ebayHeader,
      resolveEbayPublicKey: async () => pubPem,
    });
    expect(tampered.httpStatus).toBe(401);

    // Stale replay timestamp (>5 min old) -> 400
    const oldTs = String(Math.floor(Date.now() / 1000) - 600);
    const revBody = Buffer.from(JSON.stringify({ event_id: 'rev-evt-1', topic: 'offers/new' }));
    const revSig = crypto.createHmac('sha256', reverbSecret).update(revBody).digest('hex');

    const replay = await ingestVerifiedWebhook({
      pool: ctx.pool,
      channel: 'reverb',
      pathToken: reverbPathToken,
      rawBody: revBody,
      signatureHeader: revSig,
      timestampHeader: oldTs,
    });
    expect(replay.httpStatus).toBe(400);

    // Fresh Reverb HMAC -> 202 Accepted
    const revOk = await ingestVerifiedWebhook({
      pool: ctx.pool,
      channel: 'reverb',
      pathToken: reverbPathToken,
      rawBody: revBody,
      signatureHeader: revSig,
      timestampHeader: String(Math.floor(Date.now() / 1000)),
    });
    expect(revOk).toEqual({ httpStatus: 202, deduplicated: false });
  });

  it('enforces explicit automation consent gate, persistent Poshmark 60-day/3500-cap pacing, and circuit breaker', async () => {
    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        const item = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title) VALUES ('clothing', 'Jacket') RETURNING id`,
        );
        const poshConn = (
          await tx.query<{ id: string }>(
            `INSERT INTO channels.connections (channel, environment, execution_mode, status)
             VALUES ('poshmark', 'production', 'automated', 'active') RETURNING id`,
          )
        ).rows[0]!.id;

        // Without explicit consent, automated mode MUST throw ConnectorGatingError('missing_consent')
        await expect(assertConnectionAllowed(tx, poshConn)).rejects.toThrow(ConnectorGatingError);

        // Grant explicit consent
        await tx.query(
          `INSERT INTO channels.automation_consents (connection_id, disclosure_version)
           VALUES ($1, 'v1.0')`,
          [poshConn],
        );
        const allowed = await assertConnectionAllowed(tx, poshConn);
        expect(allowed.channel).toBe('poshmark');

        // Persistent 60-day Poshmark relist cooldown
        await recordPacingEvent(tx, poshConn, 'poshmark_delist', item.rows[0]!.id);
        await expect(assertPoshmarkRelistAllowed(tx, poshConn, item.rows[0]!.id)).rejects.toThrow(
          ChannelCooldownError,
        );

        // Share cap enforcement (tested with cap = 2)
        await recordPacingEvent(tx, poshConn, 'poshmark_share');
        await recordPacingEvent(tx, poshConn, 'poshmark_share');
        await expect(assertPoshmarkShareAllowed(tx, poshConn, 2)).rejects.toThrow(
          ChannelCooldownError,
        );

        // Circuit breaker opens after 5 consecutive failures -> blocks calls -> closes on success
        for (let i = 0; i < 4; i++) {
          const r = await recordCircuitFailure(tx, poshConn, `503 error Bearer token_${i}`);
          expect(r.circuitState).toBe('closed');
        }
        const fifth = await recordCircuitFailure(tx, poshConn, '503 upstream down');
        expect(fifth.circuitState).toBe('open');
        await expect(assertConnectionAllowed(tx, poshConn)).rejects.toThrow(/circuit_open/);

        await recordCircuitSuccess(tx, poshConn);
        const recovered = await assertConnectionAllowed(tx, poshConn);
        expect(recovered.channel).toBe('poshmark');
      },
      { role: 'resale_app' },
    );
  });

  it('exercises all Tier 1 API adapters (eBay, Reverb, Discogs, Etsy) and Tier 2/Local capability contracts', async () => {
    // 1. eBay Level 0 pushdown + Send Offer to Watchers
    const ebayCalls: string[] = [];
    const ebay = createEbayAdapter({
      sandbox: true,
      fetchImpl: async (input, init) => {
        const reqUrl = input instanceof Request ? input.url : String(input);
        const method = input instanceof Request ? input.method : (init?.method ?? 'GET');
        ebayCalls.push(`${method} ${reqUrl}`);
        return new Response(
          JSON.stringify({ offerId: 'OF-1', listingId: 'LI-1', offers: [{ offerId: 'WO-1' }] }),
          {
            status: 200,
          },
        );
      },
    });
    const ebCreated = await ebay.listingPort!.createListing('tok', {
      itemId: '11111111-1111-4111-8111-111111111111',
      title: 'Test Guitar',
      description: 'Clean',
      conditionLabel: 'USED_VERY_GOOD',
      priceCents: 50000,
      photoKeys: [],
    });
    expect(ebCreated.externalListingId).toBe('OF-1');
    expect(ebCreated.externalUrl).toContain('/itm/LI-1');
    const ebRules = await ebay.negotiationRulesPort!.pushNativeRules('tok', 'OF-1', {
      offersEnabled: true,
      autoAcceptCents: 46000,
      autoDeclineCents: 40000,
    });
    expect(ebRules.applied).toBe(true);
    const ebProactive = await ebay.offerApiPort!.sendProactiveOffer!('tok', 'LI-1', 45000);
    expect(ebProactive.externalOfferId).toBe('WO-1');
    expect(
      ebayCalls.some((c) => new URL(c.split(' ')[1] ?? '').hostname === 'api.sandbox.ebay.com'),
    ).toBe(true);

    // 2. Reverb Offers API + HAL+JSON headers
    let sawHalHeader = false;
    const reverb = createReverbAdapter({
      sandbox: true,
      fetchImpl: async (input, init) => {
        const accept =
          input instanceof Request
            ? input.headers.get('accept')
            : (init?.headers as Record<string, string> | undefined)?.['Accept'];
        if (accept === 'application/hal+json') sawHalHeader = true;
        return new Response(
          JSON.stringify({
            offers: [
              { id: 77, listing_id: 55, buyer_name: 'gearhead', price: { amount_cents: 85000 } },
            ],
          }),
          { status: 200 },
        );
      },
    });
    const revOffers = await reverb.offerApiPort!.listOpenOffers('tok');
    expect(sawHalHeader).toBe(true);
    expect(revOffers[0]?.externalOfferId).toBe('77');
    expect(revOffers[0]?.buyerOfferCents).toBe(85000);

    // 3. Discogs User-Agent + 429 rate-limit guard (and never discarding 201 writes on low budget)
    const discogs429 = createDiscogsAdapter({
      userAgent: 'ResalePlatform/1.0 (+https://homelab.local)',
      fetchImpl: async () =>
        new Response(JSON.stringify({ message: 'rate limited' }), {
          status: 429,
          headers: { 'X-Discogs-Ratelimit-Remaining': '0' },
        }),
    });
    await expect(
      discogs429.negotiationRulesPort!.pushNativeRules('pat', '901', {
        offersEnabled: true,
        autoAcceptCents: null,
        autoDeclineCents: null,
      }),
    ).rejects.toThrow(ConnectorRateLimitedError);

    const discogsLowBudgetWrite = createDiscogsAdapter({
      userAgent: 'ResalePlatform/1.0 (+https://homelab.local)',
      fetchImpl: async () =>
        new Response(JSON.stringify({ listing_id: 901 }), {
          status: 201,
          headers: { 'X-Discogs-Ratelimit-Remaining': '1' },
        }),
    });
    const dgCreated = await discogsLowBudgetWrite.listingPort!.createListing('pat', {
      itemId: '11111111-1111-4111-8111-111111111111',
      title: 'Kind of Blue LP',
      description: 'Clean',
      conditionLabel: 'VG+',
      priceCents: 4500,
      photoKeys: [],
      categorySpecific: { discogs_release_id: 12345 },
    });
    expect(dgCreated.externalListingId).toBe('901');

    // 4. Etsy PKCE (oauth4webapi) + OAuth2 refresh helper + draft-only default safety
    const pkce = await createPkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
    const oauthRefresh = createOAuth2RefreshFn({
      issuer: 'https://api.etsy.com',
      tokenEndpoint: 'https://api.etsy.com/v3/public/oauth/token',
      clientId: 'etsy-client',
      authMethod: 'none',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            access_token: 'oauth4webapi_access',
            token_type: 'Bearer',
            refresh_token: 'oauth4webapi_refresh',
            expires_in: 3600,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    });
    const refreshed = await oauthRefresh('old_rt');
    expect(refreshed.accessToken).toBe('oauth4webapi_access');
    expect(refreshed.refreshToken).toBe('oauth4webapi_refresh');
    let etsyStateSent = '';
    let etsyApiKeyHeader = '';
    const etsy = createEtsyAdapter({
      apiKey: 'key123:secret456',
      shopId: '999',
      draftOnlyDefault: true,
      fetchImpl: async (input, init) => {
        etsyApiKeyHeader =
          (input instanceof Request
            ? input.headers.get('x-api-key')
            : (init?.headers as Record<string, string> | undefined)?.['x-api-key']) ?? '';
        const bodyText =
          input instanceof Request
            ? await input.clone().text()
            : await new Response(init?.body ?? '').text();
        etsyStateSent = JSON.parse(bodyText).state;
        return new Response(JSON.stringify({ listing_id: 4242 }), { status: 200 });
      },
    });
    await etsy.listingPort!.createListing('tok', {
      itemId: '11111111-1111-4111-8111-111111111111',
      title: 'Vintage Jacket',
      description: '1980s denim',
      conditionLabel: 'EUC',
      priceCents: 9500,
      photoKeys: [],
    });
    expect(etsyApiKeyHeader).toBe('key123:secret456');
    expect(etsyStateSent).toBe('draft');

    // 5. Full registry capability assertions
    const registry = createChannelRegistry({ etsyApiKey: 'k:s', etsyShopId: '1' });
    expect(registry.get('depop')?.capabilities.bindingMode).toBe('non_binding');
    expect(registry.get('grailed')?.capabilities.bindingMode).toBe('binding_instant');
    expect(registry.get('discogs')?.capabilities.supportsCounter).toBe(false);
    expect(registry.get('fb_marketplace')?.capabilities.executionModes).toEqual(['assisted']);
    expect(registry.get('offerup')?.capabilities.executionModes).toEqual(['assisted']);
    expect(registry.get('craigslist')?.capabilities.executionModes).toEqual(['assisted']);
  });
});
