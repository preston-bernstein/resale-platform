import { containsMarker } from '../core/automationMarkers.js';
import type { PlannedStep } from '../core/automationPlanner.js';
import { type StepOutcome, stepDisposition } from '../core/automationPolicy.js';
import { ConnectorError } from '../core/errors.js';
import {
  blockerFor,
  describeStep,
  hostAndPath,
  loadPhotos,
  type StepRunDeps,
} from './automationStepSupport.js';

export type { StepRunDeps };

export interface StepRunResult {
  steps: StepOutcome[];
  submitted: boolean;
  finalUrl?: string | undefined;
  /** Why the run stopped early: a failed step, a bot wall or an error status. */
  blocker?: Error;
}

interface Executed {
  outcome: StepOutcome;
  url?: string;
  blocker?: Error | undefined;
}

/**
 * Runs a plan step by step. It stops at the first failure, bot wall or skipped step, records the
 * rest as `planned`, and never stores page content: only status, markers hit and the host and path.
 */
export async function runSteps(
  deps: StepRunDeps,
  pageId: string,
  plan: readonly PlannedStep[],
): Promise<StepRunResult> {
  const result: StepRunResult = { steps: [], submitted: false };
  let stopped = false;
  for (const step of plan) {
    if (stopped) {
      result.steps.push(describeStep(step, 'planned'));
      continue;
    }
    const disposition = stepDisposition(step, deps.policy);
    if (disposition !== 'run') {
      result.steps.push(skipOutcome(step, disposition));
      stopped = true;
      continue;
    }
    const executed = await executeStep(deps, pageId, step);
    result.steps.push(executed.outcome);
    result.finalUrl = executed.url ?? result.finalUrl;
    result.submitted ||= step.submit && executed.outcome.outcome === 'done';
    if (executed.blocker) {
      result.blocker = executed.blocker;
      stopped = true;
    }
  }
  return result;
}

async function trySolve(deps: StepRunDeps, pageId: string): Promise<boolean> {
  try {
    await deps.client.solveChallenge(pageId);
    return true;
  } catch (error) {
    if (error instanceof ConnectorError) return false;
    throw error;
  }
}

async function navigate(deps: StepRunDeps, pageId: string, step: PlannedStep): Promise<Executed> {
  const nav = await deps.client.navigate(pageId, step.url ?? '');
  let content = await deps.client.content(pageId);
  let challenge = containsMarker(content, deps.recipe.challengeMarkers);
  if (challenge && (await trySolve(deps, pageId))) {
    content = await deps.client.content(pageId);
    challenge = containsMarker(content, deps.recipe.challengeMarkers);
  }
  const outcome: StepOutcome = {
    ...describeStep(step, 'done'),
    httpStatus: nav.status,
    botWall: containsMarker(content, deps.recipe.botWallMarkers),
    challenge,
    url: hostAndPath(nav.url),
  };
  return { outcome, url: nav.url, blocker: blockerFor(deps, outcome) };
}

async function interact(deps: StepRunDeps, pageId: string, step: PlannedStep): Promise<Executed> {
  const done = describeStep(step, 'done');
  const selector = step.selector ?? '';
  if (step.action === 'fill') await deps.client.fill(pageId, selector, step.value ?? '');
  if (step.action === 'upload') await deps.client.upload(pageId, selector, await loadPhotos(deps));
  if (step.action === 'wait') await deps.sleep(step.waitMs ?? 0);
  if (step.action === 'click') {
    const { url } = await deps.client.click(pageId, selector);
    return { outcome: { ...done, url: hostAndPath(url) }, url };
  }
  return { outcome: done };
}

async function executeStep(
  deps: StepRunDeps,
  pageId: string,
  step: PlannedStep,
): Promise<Executed> {
  try {
    return step.action === 'navigate'
      ? await navigate(deps, pageId, step)
      : await interact(deps, pageId, step);
  } catch (error) {
    const code = error instanceof ConnectorError ? error.code : 'STEP_ERROR';
    if (step.optional) {
      return { outcome: { ...describeStep(step, 'skipped_optional'), error: code } };
    }
    const outcome: StepOutcome = { ...describeStep(step, 'failed'), error: code };
    return { outcome, blocker: error instanceof Error ? error : new Error(code) };
  }
}

function skipOutcome(
  step: PlannedStep,
  disposition: ReturnType<typeof stepDisposition>,
): StepOutcome {
  return describeStep(
    step,
    disposition === 'skip_submit' ? 'skipped_submit' : 'skipped_no_session',
  );
}
