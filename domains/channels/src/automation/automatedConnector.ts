import { unwrap, ValidationError } from '#generic/errors.js';
import { classifyRemoteState, extractListingId } from '../core/automationMarkers.js';
import { buildListingVars, type PlanVars, planSteps } from '../core/automationPlanner.js';
import { AUTOMATION_RECIPES } from '../core/automationRecipes.js';
import type { AutomationOperation } from '../core/automationRecipeTypes.js';
import { ConnectorPlatformError } from '../core/errors.js';
import type {
  AdapterListingPayload,
  AdapterRemoteState,
  ListingMutationResult,
  ListingPort,
} from '../types.js';
import { type AutomatedConnectorConfig, runOperation } from './automationOperationRunner.js';
import { containsMarkerBlocker } from './automationRemoteStateGuard.js';
import type { StepRunResult } from './automationStepRunner.js';
import { withSidecarPage } from './sidecarPage.js';

const HTTP_NOT_FOUND = 404;

const idVars = (listingId: string): PlanVars => ({ listingId });

/**
 * ListingPort backed by a stealth-sidecar browser profile. The `accessToken` argument is part
 * of the shared port shape and is unused: the signed-in session lives in the browser profile.
 */
export function createAutomatedListingPort(config: AutomatedConnectorConfig): ListingPort {
  return {
    createListing: (_token, payload) => create(config, payload),
    updateListing: (_token, listingId, patch) => update(config, listingId, patch),
    pauseListing: (_token, listingId) => runMutation(config, 'pause', listingId),
    resumeListing: (_token, listingId) => runMutation(config, 'resume', listingId),
    delist: (_token, listingId) => runMutation(config, 'delist', listingId),
    getRemoteState: (_token, listingId) => readRemoteState(config, listingId),
  };
}

export type { AutomatedConnectorConfig };

function firstStepNotFound(run: StepRunResult): boolean {
  return run.steps[0]?.httpStatus === HTTP_NOT_FOUND;
}

async function runMutation(
  config: AutomatedConnectorConfig,
  operation: AutomationOperation,
  listingId: string,
): Promise<ListingMutationResult> {
  const { run } = await runOperation(config, operation, idVars(listingId));
  return firstStepNotFound(run) ? { ok: false, reason: 'not_found' } : { ok: true };
}

async function create(
  config: AutomatedConnectorConfig,
  payload: AdapterListingPayload,
): Promise<{ externalListingId: string; externalUrl?: string }> {
  const { run, report } = await runOperation(
    config,
    'create',
    buildListingVars(payload),
    payload.photoKeys,
  );
  if (!report.submitted) return { externalListingId: `dryrun:${payload.itemId}` };
  const recipe = AUTOMATION_RECIPES[config.channel];
  const id = run.finalUrl ? extractListingId(recipe, run.finalUrl) : null;
  if (!id || !report.finalUrl) {
    throw new ConnectorPlatformError(
      config.channel,
      'NO_LISTING_ID',
      'listing id not found after submit',
    );
  }
  return { externalListingId: id, externalUrl: report.finalUrl };
}

async function update(
  config: AutomatedConnectorConfig,
  listingId: string,
  patch: Partial<Pick<AdapterListingPayload, 'title' | 'description' | 'priceCents'>>,
): Promise<ListingMutationResult> {
  const hasText = patch.title !== undefined || patch.description !== undefined;
  if (hasText && (patch.title === undefined || patch.description === undefined)) {
    throw new ValidationError('Automated updates need both title and description together');
  }
  const steps: [AutomationOperation, PlanVars][] = [];
  if (patch.priceCents !== undefined) {
    const vars = buildListingVars({
      itemId: listingId,
      title: '',
      description: '',
      conditionLabel: '',
      priceCents: patch.priceCents,
    });
    steps.push(['update_price', { ...vars, listingId }]);
  }
  if (patch.title !== undefined && patch.description !== undefined) {
    steps.push([
      'update_details',
      { listingId, title: patch.title, description: patch.description },
    ]);
  }
  for (const [operation, vars] of steps) {
    const { run } = await runOperation(config, operation, vars);
    if (firstStepNotFound(run)) return { ok: false, reason: 'not_found' };
  }
  return { ok: true };
}

async function readRemoteState(
  config: AutomatedConnectorConfig,
  listingId: string,
): Promise<AdapterRemoteState> {
  const recipe = AUTOMATION_RECIPES[config.channel];
  const [step] = unwrap(
    planSteps(
      recipe,
      [{ id: 'open-listing', action: 'navigate', url: recipe.listingUrl }],
      idVars(listingId),
    ),
  );
  const { value } = await withSidecarPage(config.client, config.profile, async (pageId) => {
    const nav = await config.client.navigate(pageId, step?.url ?? '');
    return { status: nav.status, content: await config.client.content(pageId) };
  });
  containsMarkerBlocker(recipe, value.content);
  return classifyRemoteState(recipe, value);
}
