import { channelApi } from './channelApi';
import { inventoryApi } from './inventoryApi';
import type { paths } from './openapiTypes';
import { operationsApi } from './operationsApi';

export { formatCents, parseUsdToCents } from './format';
export type * from './types';

/**
 * Compile-time contract assertion binding this client to docs/openapi/operator-api.json.
 * @public
 */
export type OperatorApiPaths = paths;

export const api = { ...operationsApi, ...inventoryApi, ...channelApi };
