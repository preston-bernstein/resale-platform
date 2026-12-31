import { isNullish } from '#generic/nullish.js';
import type { SatelliteDetails } from '#inventory';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId, ItemCategory } from '#product/coreTypes.js';
import type { ChannelFeeProfile } from '../types.js';

export const DEFAULT_FEE_PROFILES: Readonly<Record<ChannelId, ChannelFeeProfile>> =
  Object.fromEntries(
    (Object.keys(CHANNEL_CATALOG) as ChannelId[]).map((channel) => [
      channel,
      {
        channel,
        ...CHANNEL_CATALOG[channel].defaultFee,
        pricingStrategy: 'canonical_gross' as const,
      },
    ]),
  ) as Record<ChannelId, ChannelFeeProfile>;

type FieldSpec = readonly [key: string, label: string, unit?: string];

const CATEGORY_FIELD_SPECS: Readonly<Record<ItemCategory, readonly FieldSpec[]>> = {
  book: [
    ['author', 'Author'],
    ['publisher', 'Publisher'],
    ['isbn', 'ISBN'],
    ['edition_notes', 'Edition'],
    ['condition', 'Condition'],
  ],
  clothing: [
    ['brand', 'Brand'],
    ['size_label', 'Size'],
    ['color_name', 'Color'],
    ['material_name', 'Material'],
    ['department_name', 'Department'],
    ['pit_to_pit_in', 'Pit to Pit', '"'],
    ['length_in', 'Length', '"'],
    ['sleeve_length_in', 'Sleeve', '"'],
    ['waist_in', 'Waist', '"'],
    ['rise_in', 'Rise', '"'],
    ['inseam_in', 'Inseam', '"'],
    ['leg_opening_in', 'Leg Opening', '"'],
    ['hip_in', 'Hip', '"'],
    ['condition', 'Condition'],
  ],
  electronics: [
    ['brand', 'Brand'],
    ['model', 'Model'],
    ['processor', 'Processor'],
    ['ram_gb', 'RAM', 'GB'],
    ['storage_gb', 'Storage', 'GB'],
    ['screen_size_in', 'Screen', '"'],
    ['battery_health_pct', 'Battery Health', '%'],
    ['battery_cycle_count', 'Battery Cycles'],
    ['accessories_included', 'Includes'],
    ['condition', 'Condition'],
  ],
  music_media: [
    ['artist', 'Artist'],
    ['release_title', 'Release'],
    ['format', 'Format'],
    ['label', 'Label'],
    ['catalog_number', 'Catalog #'],
    ['release_year', 'Year'],
    ['condition', 'Media Condition'],
    ['sleeve_condition', 'Sleeve Condition'],
  ],
  music_gear: [
    ['make', 'Make'],
    ['model', 'Model'],
    ['year_or_era', 'Year/Era'],
    ['finish', 'Finish'],
    ['functional_notes', 'Functional Notes'],
    ['includes_case', 'Includes Case'],
    ['condition', 'Condition'],
  ],
  general: [
    ['brand', 'Brand'],
    ['model_or_maker', 'Maker'],
    ['era_or_year', 'Era/Year'],
    ['material', 'Material'],
    ['condition', 'Condition'],
  ],
};

export const EBAY_CONDITION_MAP: Readonly<Record<string, string>> = {
  NWT: 'NEW_WITH_TAGS',
  NWOT: 'NEW_WITHOUT_TAGS',
  New: 'NEW',
  'Brand New': 'NEW',
  'Like New': 'LIKE_NEW',
  M: 'LIKE_NEW',
  NM: 'USED_EXCELLENT',
  Mint: 'USED_EXCELLENT',
  EUC: 'USED_EXCELLENT',
  Excellent: 'USED_EXCELLENT',
  'VG+': 'USED_VERY_GOOD',
  'Very Good': 'USED_VERY_GOOD',
  VG: 'USED_GOOD',
  GUC: 'USED_GOOD',
  Good: 'USED_GOOD',
  'G+': 'USED_ACCEPTABLE',
  G: 'USED_ACCEPTABLE',
  Acceptable: 'USED_ACCEPTABLE',
  Fair: 'USED_ACCEPTABLE',
  F: 'USED_ACCEPTABLE',
  Poor: 'USED_ACCEPTABLE',
  P: 'USED_ACCEPTABLE',
  'For Parts': 'FOR_PARTS_OR_NOT_WORKING',
  'Non Functioning': 'FOR_PARTS_OR_NOT_WORKING',
};

export function buildCategoryDetailsBlock(
  category: ItemCategory,
  details: SatelliteDetails,
): string {
  const rec = details as unknown as Record<string, unknown>;
  const lines: string[] = [];
  for (const [key, label, unit] of CATEGORY_FIELD_SPECS[category]) {
    const formatted = formatDetailValue(rec[key], unit);
    if (formatted !== null) lines.push(`${label}: ${formatted}`);
  }
  appendExtraAttributes(rec['attributes_json'], lines);
  return lines.join('\n');
}

function formatDetailValue(value: unknown, unit = ''): string | null {
  if (isNullish(value) || value === false) return null;
  if (value === true) return 'Yes';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? `${trimmed}${unit}` : null;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return `${String(value)}${unit}`;
  }
  return `${JSON.stringify(value)}${unit}`;
}

function appendExtraAttributes(extra: unknown, lines: string[]): void {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return;
  const extraRecord = extra as Record<string, unknown>;
  for (const key of Object.keys(extraRecord).sort()) {
    const formatted = formatDetailValue(extraRecord[key]);
    if (formatted !== null) lines.push(`${key}: ${formatted}`);
  }
}
