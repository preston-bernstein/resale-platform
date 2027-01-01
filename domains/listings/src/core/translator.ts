import { configure } from 'safe-stable-stringify';
import { sha256Hex } from '#generic/security/crypto.js';
import { err, ok, PreconditionError, type Result, ValidationError } from '#generic/errors.js';
import { assertNonNegativeCents, computeNetParityGrossCents } from '#generic/money/money.js';
import { isNullish, orIfEmpty } from '#generic/nullish.js';
import { sha256Hex } from '#generic/security/crypto.js';
import type { CanonicalItem, ItemPhoto, SatelliteDetails } from '#inventory';
import { CHANNEL_CATALOG, isCategoryEligibleForChannel } from '#product/channelCatalog.js';
import type { ChannelId, ItemCategory } from '#product/coreTypes.js';
import type { ChannelDraft, ChannelFeeProfile } from '../types.js';
import {
  buildCategoryDetailsBlock,
  DEFAULT_FEE_PROFILES,
  EBAY_CONDITION_MAP,
} from './translatorCatalog.js';

export { DEFAULT_FEE_PROFILES };
export const isCategoryEligible = isCategoryEligibleForChannel;

const stableStringify = configure({ deterministic: true });
const graphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const WORD_BOUNDARY_MIN_RATIO = 0.5;

export function truncateOnWordBoundary(text: string, maxLen: number): string {
  if (!Number.isSafeInteger(maxLen) || maxLen < 1) {
    // WHY: every caller passes a catalog constant, so a bad limit is a bug, not a domain failure.
    throw new RangeError(`maxLen must be a positive integer, got ${maxLen}`);
  }
  const clean = text.trim().replaceAll(/\s+/g, ' ');
  const graphemes = Array.from(graphemeSegmenter.segment(clean), (s) => s.segment);
  if (graphemes.length <= maxLen) return clean;
  const slice = graphemes.slice(0, maxLen).join('');
  if (graphemes[maxLen] === ' ') return slice;
  const lastSpace = slice.lastIndexOf(' ');
  return lastSpace > Math.floor(slice.length * WORD_BOUNDARY_MIN_RATIO)
    ? slice.slice(0, lastSpace)
    : slice.trim();
}

export function mapConditionForChannel(
  _category: ItemCategory,
  rawCondition: string,
  channel: ChannelId,
): string {
  return channel === 'ebay' ? (EBAY_CONDITION_MAP[rawCondition] ?? 'USED_GOOD') : rawCondition;
}

export function computeChannelAskPriceCents(
  item: Pick<CanonicalItem, 'listing_price_cents' | 'target_net_floor_cents'>,
  profile: ChannelFeeProfile,
): Result<number, PreconditionError> {
  if (isNullish(item.listing_price_cents)) {
    return err(
      new PreconditionError(
        'Cannot translate listing price when canonical listing_price_cents is null',
        'MISSING_LISTING_PRICE',
      ),
    );
  }
  assertNonNegativeCents(item.listing_price_cents, 'listing_price_cents');
  return ok(
    profile.pricingStrategy === 'canonical_gross'
      ? item.listing_price_cents
      : computeNetParityGrossCents(item.listing_price_cents, profile),
  );
}

function selectPhotoKeys(photos: readonly ItemPhoto[], limit: number): string[] {
  return [...photos]
    .sort((a, b) => a.sort_order - b.sort_order)
    .slice(0, limit)
    .map((p) => p.storage_key);
}

export interface TranslateChannelInput {
  item: CanonicalItem;
  details: SatelliteDetails;
  photos: readonly ItemPhoto[];
  channel: ChannelId;
  feeProfile?: ChannelFeeProfile;
  titleOverride?: string | null;
}

/**
 * Pure deterministic translation from canonical inventory item + satellite details
 * into a channel-ready listing draft. Explicitly excludes private `item.notes`.
 */
export function translateForChannel(
  params: TranslateChannelInput,
): Result<ChannelDraft, ValidationError | PreconditionError> {
  const { item, channel } = params;
  if (!isCategoryEligibleForChannel(channel, item.category)) {
    return err(
      new ValidationError(
        `Channel ${channel} does not support category ${item.category}`,
        { channel, category: item.category },
        'UNSUPPORTED_CATEGORY',
      ),
    );
  }
  const profile = params.feeProfile ?? DEFAULT_FEE_PROFILES[channel];
  const price = computeChannelAskPriceCents(item, profile);
  return price.ok ? ok(buildDraft(params, price.value)) : price;
}

function buildDraft(params: TranslateChannelInput, channelPriceCents: number): ChannelDraft {
  const { item, details, photos, channel, titleOverride } = params;
  const entry = CHANNEL_CATALOG[channel];
  const title = truncateOnWordBoundary(
    orIfEmpty(titleOverride?.trim(), item.title),
    entry.titleLimit,
  );
  const detailBlock = buildCategoryDetailsBlock(item.category, details);
  const description = [item.description?.trim(), detailBlock].filter(Boolean).join('\n\n');
  const conditionLabel = mapConditionForChannel(item.category, details.condition, channel);
  const photoKeys = selectPhotoKeys(photos, entry.photoLimit);
  const inventoryHash = sha256Hex(
    stableStringify({ title, description, conditionLabel, channelPriceCents, photoKeys }) as string,
  );
  return {
    channel,
    category: item.category,
    title,
    description,
    conditionLabel,
    channelPriceCents,
    photoKeys,
    inventoryHash,
  };
}
