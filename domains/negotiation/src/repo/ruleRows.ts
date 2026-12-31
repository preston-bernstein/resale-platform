import { z } from 'zod';
import type { AppliedRulesSnapshot } from '../core/nativeRules.js';

const appliedRules: z.ZodType<AppliedRulesSnapshot> = z.object({
  offersEnabled: z.boolean(),
  autoAcceptCents: z.number().int().nullable(),
  autoDeclineCents: z.number().int().nullable(),
  maxDiscountPct: z.number().nullable(),
});

// WHY: a snapshot of another shape reads as none, so the rules are pushed again.
export const appliedRulesRow = z.object({
  applied_rules_json: appliedRules.nullable().catch(null),
});
export const minOfferRow = z.object({ min_offered: z.number().int().nullable() });
