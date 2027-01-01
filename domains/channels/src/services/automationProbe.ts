import { unwrap } from '#generic/errors.js';
import { runSteps, type StepRunDeps } from '../automation/automationStepRunner.js';
import { withSidecarPage } from '../automation/sidecarPage.js';
import { planSteps } from '../core/automationPlanner.js';
import type { AutomationReport, StepOutcome } from '../core/automationPolicy.js';
import { AUTOMATION_RECIPES } from '../core/automationRecipes.js';
import type { AutomatedChannel } from '../core/automationRecipeTypes.js';
import { type AutomationRuntime, createRuntimeClient } from './automationRuntime.js';

/**
 * Reachability check: opens a throwaway context (no profile, no login) and visits the
 * marketplace's public pages. It needs no consent because it touches no account. Each page
 * is recorded on its own, so one blocked page does not hide the next.
 */
export async function runAutomationProbe(params: {
  runtime: AutomationRuntime;
  channel: AutomatedChannel;
}): Promise<{ report: AutomationReport }> {
  const { channel } = params;
  const recipe = AUTOMATION_RECIPES[channel];
  const client = createRuntimeClient(params.runtime, channel);
  const deps = {
    client,
    recipe,
    policy: { interact: false, submit: false },
    photoKeys: [],
    sleep: () => Promise.resolve(),
  };
  const { value, cleanupFailed } = await withSidecarPage(
    client,
    { namespace: `probe-${channel}` },
    (pageId) => visitEachPage(deps, pageId),
  );
  const report: AutomationReport = {
    channel,
    operation: 'probe',
    mode: 'dry_run',
    reason: 'no_session',
    steps: value,
    submitted: false,
    cleanupFailed,
  };
  return { report };
}

async function visitEachPage(deps: StepRunDeps, pageId: string): Promise<StepOutcome[]> {
  const steps: StepOutcome[] = [];
  for (const step of unwrap(planSteps(deps.recipe, deps.recipe.probe, {}))) {
    steps.push(...(await runSteps(deps, pageId, [step])).steps);
  }
  return steps;
}
