import type { FeeSchedule } from '../generic/money/money.js';
import {
  ALL_ITEM_CATEGORIES,
  type BindingMode,
  type ChannelId,
  type ExecutionMode,
  type ItemCategory,
  type NegotiationLevel,
} from './coreTypes.js';

export interface ChannelCatalogEntry {
  readonly channel: ChannelId;
  readonly displayName: string;
  readonly tier: 1 | 2;
  readonly executionModes: readonly ExecutionMode[];
  readonly defaultMode: ExecutionMode;
  readonly supportedCategories: readonly ItemCategory[];
  readonly negotiationLevel: NegotiationLevel;
  readonly supportsCounter: boolean;
  readonly supportsPause: boolean;
  readonly bindingMode: BindingMode;
  readonly titleLimit: number;
  readonly photoLimit: number;
  readonly defaultFee: FeeSchedule;
}

export const TIER2_CHANNEL_ENTRIES = {
  poshmark: {
    channel: 'poshmark',
    displayName: 'Poshmark',
    tier: 2,
    executionModes: ['assisted', 'automated'],
    defaultMode: 'assisted',
    supportedCategories: ['clothing', 'general'],
    negotiationLevel: 2,
    supportsCounter: true,
    supportsPause: true,
    bindingMode: 'binding_instant',
    titleLimit: 80,
    photoLimit: 16,
    defaultFee: {
      feePercentBps: 2000,
      fixedFeeCents: 295,
      flatFeeBelowCents: 1500,
      roundingMode: 'nearest_dollar',
    },
  },
  mercari: {
    channel: 'mercari',
    displayName: 'Mercari',
    tier: 2,
    executionModes: ['assisted', 'automated'],
    defaultMode: 'assisted',
    supportedCategories: ALL_ITEM_CATEGORIES,
    negotiationLevel: 0,
    supportsCounter: true,
    supportsPause: true,
    bindingMode: 'binding_instant',
    titleLimit: 80,
    photoLimit: 12,
    defaultFee: { feePercentBps: 1000, fixedFeeCents: 0, roundingMode: 'nearest_dollar' },
  },
  depop: {
    channel: 'depop',
    displayName: 'Depop',
    tier: 2,
    executionModes: ['assisted', 'automated'],
    defaultMode: 'assisted',
    supportedCategories: ['clothing', 'general'],
    negotiationLevel: 2,
    supportsCounter: true,
    supportsPause: false,
    bindingMode: 'non_binding',
    titleLimit: 100,
    photoLimit: 8,
    defaultFee: { feePercentBps: 330, fixedFeeCents: 45, roundingMode: 'nearest_dollar' },
  },
  grailed: {
    channel: 'grailed',
    displayName: 'Grailed',
    tier: 2,
    executionModes: ['assisted', 'automated'],
    defaultMode: 'assisted',
    supportedCategories: ['clothing'],
    negotiationLevel: 2,
    supportsCounter: true,
    supportsPause: false,
    bindingMode: 'binding_instant',
    titleLimit: 100,
    photoLimit: 20,
    defaultFee: { feePercentBps: 1249, fixedFeeCents: 49, roundingMode: 'nearest_dollar' },
  },
  swappa: {
    channel: 'swappa',
    displayName: 'Swappa',
    tier: 2,
    executionModes: ['assisted', 'automated'],
    defaultMode: 'assisted',
    supportedCategories: ['electronics'],
    negotiationLevel: 2,
    supportsCounter: true,
    supportsPause: false,
    bindingMode: 'binding_payment_pending',
    titleLimit: 100,
    photoLimit: 12,
    defaultFee: { feePercentBps: 650, fixedFeeCents: 0, roundingMode: 'nearest_dollar' },
  },
  vinted: {
    channel: 'vinted',
    displayName: 'Vinted',
    tier: 2,
    executionModes: ['assisted', 'automated'],
    defaultMode: 'assisted',
    supportedCategories: ['clothing', 'book', 'general'],
    negotiationLevel: 2,
    supportsCounter: true,
    supportsPause: true,
    bindingMode: 'binding_instant',
    titleLimit: 100,
    photoLimit: 20,
    defaultFee: { feePercentBps: 0, fixedFeeCents: 0, roundingMode: 'nearest_dollar' },
  },
} as const satisfies Record<string, ChannelCatalogEntry>;
