import crypto from 'node:crypto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { withTenantTx } from '#generic/db.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { ingestVerifiedWebhook } from '../src/index.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

const EBAY_PATH_TOKEN = 'ebay_secret_route_token_1234567890';
const REVERB_PATH_TOKEN = 'reverb_secret_route_token_0987654321';
const REVERB_SECRET = 'whsec_reverb_super_secret';

async function seedWebhookEndpoints() {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const insertConnection = async (channel: string) =>
        (
          await tx.query<{ id: string }>(
            `INSERT INTO channels.connections (channel, environment, execution_mode, status)
             VALUES ($1, 'sandbox', 'api', 'active') RETURNING id`,
            [channel],
          )
        ).rows[0]!.id;
      const ebayConn = await insertConnection('ebay');
      const revConn = await insertConnection('reverb');

      await tx.query(
        `INSERT INTO channels.webhook_endpoints (connection_id, channel, path_token)
         VALUES ($1, 'ebay', $2)`,
        [ebayConn, EBAY_PATH_TOKEN],
      );
      await tx.query(
        `INSERT INTO channels.webhook_endpoints (connection_id, channel, path_token, verification_secret)
         VALUES ($1, 'reverb', $2, $3)`,
        [revConn, REVERB_PATH_TOKEN, REVERB_SECRET],
      );
    },
    { role: 'resale_app' },
  );
}

function signEbayWebhook() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const rawBody = Buffer.from(
    JSON.stringify({
      metadata: { topic: 'ORDER_CONFIRMED' },
      notification: { notificationId: 'evt-ebay-1', publishDate: new Date().toISOString() },
    }),
  );
  const signer = crypto.createSign('SHA256');
  signer.update(rawBody);
  signer.end();
  const sigBase64 = signer.sign(privateKey).toString('base64');
  const header = Buffer.from(
    JSON.stringify({ alg: 'ecdsa', kid: 'kid-1', signature: sigBase64, digest: 'SHA256' }),
  ).toString('base64');
  return { pubPem, rawBody, header };
}

it('verifies eBay ECDSA webhooks, deduplicates deliveries, and rejects tampered bodies', async () => {
  await seedWebhookEndpoints();
  const { pubPem, rawBody, header } = signEbayWebhook();
  const deliver = (body: Buffer) =>
    ingestVerifiedWebhook({
      pool: ctx.pool,
      channel: 'ebay',
      pathToken: EBAY_PATH_TOKEN,
      rawBody: body,
      signatureHeader: header,
      resolveEbayPublicKey: () => Promise.resolve(pubPem),
    });

  expect(await deliver(rawBody)).toEqual({ httpStatus: 202, deduplicated: false });
  // Duplicate delivery -> 202 + deduplicated: true
  expect(await deliver(rawBody)).toEqual({ httpStatus: 202, deduplicated: true });
  // Tampered body -> 401
  const tampered = await deliver(Buffer.from(`${rawBody.toString('utf8')} `));
  expect(tampered.httpStatus).toBe(401);
});

it('verifies Reverb HMAC webhooks and blocks stale replays', async () => {
  await seedWebhookEndpoints();
  const revBody = Buffer.from(JSON.stringify({ event_id: 'rev-evt-1', topic: 'offers/new' }));
  const revSig = crypto.createHmac('sha256', REVERB_SECRET).update(revBody).digest('hex');
  const deliver = (timestampHeader: string) =>
    ingestVerifiedWebhook({
      pool: ctx.pool,
      channel: 'reverb',
      pathToken: REVERB_PATH_TOKEN,
      rawBody: revBody,
      signatureHeader: revSig,
      timestampHeader,
    });

  // Stale replay timestamp (>5 min old) -> 400
  const replay = await deliver(String(Math.floor(Date.now() / 1000) - 600));
  expect(replay.httpStatus).toBe(400);

  // Fresh Reverb HMAC -> 202 Accepted
  const revOk = await deliver(String(Math.floor(Date.now() / 1000)));
  expect(revOk).toEqual({ httpStatus: 202, deduplicated: false });
});
