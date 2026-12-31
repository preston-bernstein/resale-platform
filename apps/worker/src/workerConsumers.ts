import {
  listQueuedInboundWebhooks,
  markInboundWebhookStatus,
  type QueuedInboundWebhookRow,
} from '#channels';
import { type DbClient, type DbPool, withTenantTx } from '#generic/db.js';
import type { AlertSink } from '#generic/ntfy.js';
import { advanceOutboxCursor, readUnprocessedOutboxBatch } from '#inventory';
import { enqueueOutboxSyncForItem, recordExternalSaleAndFanout } from '#listings';
import { ingestInboundOffer, notifyOfferAwaitingReview } from '#negotiation';
import {
  type AlertLinkBuilder,
  type AlertLinkConfig,
  createTenantAlertLinks,
} from '#product/actionTokens.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';

const OUTBOX_CONSUMER_NAME = 'worker:listings_sync';
const CONSUMER_BATCH_LIMIT = 20;

export interface ConsumerRunnerContext {
  pools: { appPool: DbPool };
  runAsDispatcher: <T>(fn: (tx: DbClient) => Promise<T>) => Promise<T>;
  appRoleOpt?: { role: string } | undefined;
  alertSink: AlertSink;
  linkConfig?: AlertLinkConfig | undefined;
  onError?: ((err: unknown, context: string) => void) | undefined;
}

const asStr = (val: unknown) =>
  typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
const asCents = (val: unknown) =>
  typeof val === 'number' && Number.isSafeInteger(val) && val >= 0 ? val : undefined;

async function handleOrderSoldWebhook(
  tx: DbClient,
  wh: QueuedInboundWebhookRow,
  itemId: string,
  alertCtx: { alertSink: AlertSink; links?: AlertLinkBuilder | undefined },
): Promise<'processed' | 'ignored'> {
  const salePriceCents = asCents(wh.raw_payload['salePriceCents']);
  const saleDate = asStr(wh.raw_payload['saleDate']);
  if (salePriceCents === undefined || !saleDate) return 'ignored';
  const externalOrderRef = asStr(wh.raw_payload['externalOrderRef']) ?? wh.external_event_id;
  const input = { itemId, winningChannel: wh.channel, salePriceCents, saleDate, externalOrderRef };
  await recordExternalSaleAndFanout(tx, input, alertCtx.alertSink, alertCtx.links);
  return 'processed';
}

function parseOfferInput(wh: QueuedInboundWebhookRow, itemId: string) {
  const channelListingId = asStr(wh.raw_payload['channelListingId']);
  const buyerOfferCents = asCents(wh.raw_payload['buyerOfferCents']);
  if (!channelListingId || buyerOfferCents === undefined) return null;
  const estimatedNetCents = asCents(wh.raw_payload['estimatedNetCents']) ?? buyerOfferCents;
  return {
    itemId,
    channelListingId,
    channel: wh.channel,
    externalThreadId: asStr(wh.raw_payload['externalThreadId']) ?? wh.external_event_id,
    buyerHandle: asStr(wh.raw_payload['buyerHandle']) ?? 'buyer',
    bindingMode: CHANNEL_CATALOG[wh.channel].bindingMode,
    buyerOfferCents,
    estimatedNetCents,
    buyerMessage: asStr(wh.raw_payload['buyerMessage']) ?? null,
    idempotencyKey: `wh:${wh.channel}:${wh.external_event_id}`,
  };
}

async function handleOfferReceivedWebhook(
  tx: DbClient,
  wh: QueuedInboundWebhookRow,
  itemId: string,
  alertCtx: { alertSink: AlertSink; links?: AlertLinkBuilder | undefined },
): Promise<'processed' | 'ignored'> {
  const offerInput = parseOfferInput(wh, itemId);
  if (!offerInput) return 'ignored';
  const ingested = await ingestInboundOffer(tx, offerInput, alertCtx.alertSink, alertCtx.links);
  if (!ingested.duplicate) {
    const itemTitle = asStr(wh.raw_payload['itemTitle']) ?? 'Listed Item';
    await notifyOfferAwaitingReview(
      alertCtx.alertSink,
      {
        threadId: ingested.threadId,
        itemTitle,
        channel: wh.channel,
        buyerOfferCents: offerInput.buyerOfferCents,
        estimatedNetCents: offerInput.estimatedNetCents,
      },
      alertCtx.links,
    );
  }
  return 'processed';
}

function dispatchSingleWebhook(
  tx: DbClient,
  wh: QueuedInboundWebhookRow,
  ctx: ConsumerRunnerContext,
): Promise<'processed' | 'ignored'> {
  const itemId = asStr(wh.raw_payload['itemId']);
  if (!itemId) return Promise.resolve('ignored');
  const links = ctx.linkConfig ? createTenantAlertLinks(ctx.linkConfig, wh.tenant_id) : undefined;
  const alertCtx = { alertSink: ctx.alertSink, links };
  if (wh.event_topic === 'order.sold') return handleOrderSoldWebhook(tx, wh, itemId, alertCtx);
  if (wh.event_topic === 'offer.received')
    return handleOfferReceivedWebhook(tx, wh, itemId, alertCtx);
  return Promise.resolve('ignored');
}

export async function drainOutboxEventBatch(ctx: ConsumerRunnerContext): Promise<number> {
  const events = await ctx.runAsDispatcher((tx) =>
    readUnprocessedOutboxBatch(tx, OUTBOX_CONSUMER_NAME, CONSUMER_BATCH_LIMIT),
  );
  let processed = 0;
  for (const ev of events) {
    try {
      await withTenantTx(
        ctx.pools.appPool,
        ev.tenant_id,
        (tx) =>
          enqueueOutboxSyncForItem(tx, {
            itemId: ev.aggregate_id,
            eventId: ev.id,
            eventType: ev.event_type,
          }),
        ctx.appRoleOpt,
      );
      await ctx.runAsDispatcher((tx) => advanceOutboxCursor(tx, OUTBOX_CONSUMER_NAME, ev.id));
      processed++;
    } catch (err) {
      ctx.onError?.(err, `outbox_event:${ev.id}`);
      break;
    }
  }
  return processed;
}

export async function drainInboundWebhookBatch(ctx: ConsumerRunnerContext): Promise<number> {
  const webhooks = await ctx.runAsDispatcher((tx) =>
    listQueuedInboundWebhooks(tx, CONSUMER_BATCH_LIMIT),
  );
  let processed = 0;
  for (const wh of webhooks) {
    try {
      await withTenantTx(
        ctx.pools.appPool,
        wh.tenant_id,
        async (tx) => markInboundWebhookStatus(tx, wh.id, await dispatchSingleWebhook(tx, wh, ctx)),
        ctx.appRoleOpt,
      );
      processed++;
    } catch (err) {
      ctx.onError?.(err, `inbound_webhook:${wh.id}`);
    }
  }
  return processed;
}
