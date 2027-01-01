import { channelApi } from './channelApi';
import { inventoryApi } from './inventoryApi';
import type { paths } from './openapiTypes';
import { operationsApi } from './operationsApi';

export type { ChannelSummary, ChannelTestResult } from './channelTypes';
export type { PhotoEdit } from './inventoryTypes';
export type { InventoryItem, ItemDetail, ItemPhoto, LocationEntry } from './inventoryTypes';
/** @public */
export type { AssistedDecisionCard } from './types';
export type {
  DashboardCounts,
  ManualTask,
  OfferWithCard,
  ReservationEntry,
  SaleConflict,
} from './types';

/**
 * Compile-time contract assertion binding this client to docs/openapi/operator-api.json.
 * @public
 */
export type OperatorApiPaths = paths;

export const api = { ...operationsApi, ...inventoryApi, ...channelApi };
