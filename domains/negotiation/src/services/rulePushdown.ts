import type { DbClient } from '#generic/db.js';
import {
  areRulesInSync,
  computeDesiredNativeRules,
  type DesiredNativeRules,
  resolveRuleSyncStatus,
  toRuleSnapshot,
} from '../core/nativeRules.js';
import {
  findAppliedNativeRules,
  markNativeRulesAppliedRow,
  upsertNativeRuleSyncRow,
} from '../repo/ruleRepo.js';

export { computeDesiredNativeRules, type DesiredNativeRules };

/**
 * Upserts desired Level 0 native rules and detects whether an outbound push is needed.
 */
export async function syncDesiredNativeRules(
  tx: DbClient,
  channelListingId: string,
  desired: DesiredNativeRules,
): Promise<{ needsPush: boolean; syncStatus: string }> {
  const applied = await findAppliedNativeRules(tx, channelListingId);
  const alreadyMatches = areRulesInSync(applied, desired);
  const syncStatus = resolveRuleSyncStatus(desired.supportMode, alreadyMatches);
  await upsertNativeRuleSyncRow(tx, channelListingId, desired, syncStatus);
  return { needsPush: syncStatus === 'pending_push', syncStatus };
}

export function markNativeRulesApplied(
  tx: DbClient,
  channelListingId: string,
  applied: DesiredNativeRules,
): Promise<void> {
  return markNativeRulesAppliedRow(tx, channelListingId, toRuleSnapshot(applied));
}
