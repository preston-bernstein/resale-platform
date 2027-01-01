import { unwrap } from '#generic/errors.js';
import type { ImageStoragePort } from '#generic/images/imageSanitizer.js';
import { type PlanVars, planOperation } from '../core/automationPlanner.js';
import type {
  AutomationReport,
  DryRunReason,
  RunMode,
  RunPolicy,
} from '../core/automationPolicy.js';
import { AUTOMATION_RECIPES } from '../core/automationRecipes.js';
import type {
  AutomatedChannel,
  AutomationOperation,
  AutomationRecipe,
} from '../core/automationRecipeTypes.js';
import { ConnectorUnsupportedOperationError } from '../core/errors.js';
import { runSteps, type StepRunResult } from './automationStepRunner.js';
import type { SidecarClient, SidecarProfile } from './sidecarClient.js';
import { withSidecarPage } from './sidecarPage.js';

export interface AutomatedConnectorConfig {
  channel: AutomatedChannel;
  client: SidecarClient;
  profile: SidecarProfile;
  policy: RunPolicy;
  photos?: ImageStoragePort | undefined;
  sleep?: ((ms: number) => Promise<void>) | undefined;
  onReport?: (report: AutomationReport) => void;
}

export const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export interface OperationRun {
  run: StepRunResult;
  report: AutomationReport;
  recipe: AutomationRecipe;
}

export async function runOperation(
  config: AutomatedConnectorConfig,
  operation: AutomationOperation,
  vars: PlanVars,
  photoKeys: readonly string[] = [],
): Promise<OperationRun> {
  if (!AUTOMATION_RECIPES[config.channel].operations[operation]) {
    throw new ConnectorUnsupportedOperationError(config.channel, operation);
  }
  const recipe = await config.client.recipe();
  const plan = unwrap(planOperation(recipe, operation, vars));
  const deps = {
    client: config.client,
    recipe,
    policy: config.policy,
    photos: config.photos,
    photoKeys,
    sleep: config.sleep ?? defaultSleep,
  };
  const { value: run, cleanupFailed } = await withSidecarPage(
    config.client,
    config.profile,
    (pageId) => runSteps(deps, pageId, plan),
  );
  const report = buildReport(config, operation, run, cleanupFailed);
  config.onReport?.(report);
  // WHY: a dry run reports a blocked page and carries on; only a live run must fail loudly.
  if (run.blocker && config.policy.submit) throw run.blocker;
  return { run, report, recipe };
}

function describePolicy(policy: RunPolicy): { mode: RunMode; reason: DryRunReason } {
  if (policy.submit) return { mode: 'live', reason: null };
  return { mode: 'dry_run', reason: policy.interact ? 'flag' : 'no_session' };
}

function publicUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const url = new URL(raw);
  return `${url.origin}${url.pathname}`;
}

function buildReport(
  config: AutomatedConnectorConfig,
  operation: AutomationOperation,
  run: StepRunResult,
  cleanupFailed: boolean,
): AutomationReport {
  return {
    channel: config.channel,
    operation,
    ...describePolicy(config.policy),
    steps: run.steps,
    submitted: run.submitted,
    cleanupFailed,
    finalUrl: publicUrl(run.finalUrl),
  };
}
