import { unwrap } from '#generic/errors.js';
import { containsMarker } from '../core/automationMarkers.js';
import { type PlanVars, planSteps } from '../core/automationPlanner.js';
import type { AutomationReport } from '../core/automationPolicy.js';
import type {
  AutomatedChannel,
  AutomationRecipe,
  RecipeStep,
} from '../core/automationRecipeTypes.js';
import { defaultSleep } from './automationOperationRunner.js';
import {
  type AutomationRuntime,
  createRuntimeClient,
  profileFor,
  withProfileLock,
} from './automationRuntime.js';
import { runSteps, type StepRunResult } from './automationStepRunner.js';
import type { SidecarClient } from './sidecarClient.js';
import { withSidecarPage } from './sidecarPage.js';

export interface LoginParams {
  runtime: AutomationRuntime;
  tenantId: string;
  channel: AutomatedChannel;
}

function loginReport(
  channel: AutomatedChannel,
  submit: boolean,
  run: StepRunResult,
  cleanupFailed: boolean,
): AutomationReport {
  return {
    channel,
    operation: 'login',
    mode: submit ? 'live' : 'dry_run',
    reason: submit ? null : 'flag',
    steps: run.steps,
    submitted: run.submitted,
    cleanupFailed,
  };
}

export interface FormRun {
  report: AutomationReport;
  loggedIn: boolean;
  challenge: boolean;
}

interface Form {
  steps: readonly RecipeStep[];
  vars: PlanVars;
}

type FormSource = (client: SidecarClient, recipe: AutomationRecipe) => Form | Promise<Form>;

/** Fills one account form in the channel's browser profile and reads what page came back. */
export async function runAccountForm(
  params: LoginParams,
  source: FormSource,
  submit = !params.runtime.dryRun,
): Promise<FormRun> {
  const { runtime, tenantId, channel } = params;
  const client = createRuntimeClient(runtime, channel);
  const recipe = await client.recipe();
  const form = await source(client, recipe);
  const plan = unwrap(planSteps(recipe, form.steps, form.vars));
  const profile = profileFor(runtime, tenantId, channel);
  const policy = { interact: true, submit };
  const deps = { client, recipe, policy, photoKeys: [], sleep: runtime.sleep ?? defaultSleep };
  const { value, cleanupFailed } = await withProfileLock(profile.namespace, () =>
    withSidecarPage(client, profile, async (pageId) => {
      const run = await runSteps(deps, pageId, plan);
      return { run, content: run.submitted ? await client.content(pageId) : '' };
    }),
  );
  return {
    report: loginReport(channel, submit, value.run, cleanupFailed),
    loggedIn: containsMarker(value.content, recipe.loggedInMarkers),
    challenge: containsMarker(value.content, recipe.challengeMarkers),
  };
}

export interface SignupProfile {
  email: string;
  password: string;
  username?: string | undefined;
  firstName?: string | undefined;
  lastName?: string | undefined;
}

/** Fills the marketplace's sign-up form. A field its steps need and the profile lacks fails loudly. */
export function runAccountSignup(params: LoginParams, profile: SignupProfile): Promise<FormRun> {
  const vars = Object.fromEntries(
    Object.entries(profile).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  return runAccountForm(params, async (client) => ({ steps: await client.signupSteps(), vars }));
}
