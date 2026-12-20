import { createAutomatedListingPort } from '../../adapters/automation/automatedConnector.js';
import {
  type AutomationReport,
  type DryRunReason,
  decideRunPolicy,
  type PolicyDecision,
  type RunMode,
} from '../../core/automation/policy.js';
import type { AutomatedChannel, AutomationOperation } from '../../core/automation/recipeTypes.js';
import { hasVerifiedSession } from '../../core/automation/sessionPayload.js';
import type { AdapterListingPayload, ListingPort } from '../../types.js';
import {
  assertPacingAllowed,
  openAutomationGate,
  type PacingParams,
  settleLiveRun,
} from './automationGate.js';
import {
  type AutomationRuntime,
  createRuntimeClient,
  profileFor,
  withProfileLock,
} from './automationRuntime.js';

export type AutomationRequest =
  | { kind: 'create'; payload: AdapterListingPayload }
  | {
      kind: 'update';
      externalListingId: string;
      itemId?: string;
      patch: Partial<Pick<AdapterListingPayload, 'title' | 'description' | 'priceCents'>>;
    }
  | { kind: 'pause' | 'resume' | 'delist'; externalListingId: string; itemId?: string };

export interface AutomationRunParams {
  runtime: AutomationRuntime;
  tenantId: string;
  channel: AutomatedChannel;
  request: AutomationRequest;
}

export interface AutomationRunResult {
  channel: AutomatedChannel;
  mode: RunMode;
  reason: DryRunReason;
  reports: AutomationReport[];
  result: unknown;
}

const OPERATION_BY_KIND: Readonly<Record<AutomationRequest['kind'], AutomationOperation>> = {
  create: 'create',
  update: 'update_details',
  pause: 'pause',
  resume: 'resume',
  delist: 'delist',
};

function dispatch(port: ListingPort, request: AutomationRequest): Promise<unknown> {
  switch (request.kind) {
    case 'create':
      return port.createListing('', request.payload);
    case 'update':
      return port.updateListing('', request.externalListingId, request.patch);
    case 'pause':
      return port.pauseListing('', request.externalListingId);
    case 'resume':
      return port.resumeListing('', request.externalListingId);
    case 'delist':
      return port.delist('', request.externalListingId);
  }
}

function pacingFor(params: AutomationRunParams, connectionId: string): PacingParams {
  const { request } = params;
  return {
    tenantId: params.tenantId,
    channel: params.channel,
    connectionId,
    operation: OPERATION_BY_KIND[request.kind],
    itemId: request.kind === 'create' ? request.payload.itemId : request.itemId,
  };
}

async function runGated(
  params: AutomationRunParams,
  decision: PolicyDecision,
): Promise<{ result: unknown; reports: AutomationReport[] }> {
  const { runtime, tenantId, channel } = params;
  const reports: AutomationReport[] = [];
  const profile = profileFor(runtime, tenantId, channel);
  const port = createAutomatedListingPort({
    channel,
    client: createRuntimeClient(runtime, channel),
    profile,
    policy: decision.policy,
    photos: runtime.photos,
    sleep: runtime.sleep,
    onReport: (report) => reports.push(report),
  });
  const result = await withProfileLock(profile.namespace, () => dispatch(port, params.request));
  return { result, reports };
}

async function executeGated(
  params: AutomationRunParams,
  dryRun: boolean,
): Promise<AutomationRunResult> {
  const { runtime, tenantId, channel } = params;
  const gate = await openAutomationGate(runtime, { tenantId, channel });
  const decision = decideRunPolicy({ dryRun, hasSession: hasVerifiedSession(gate.session) });
  const pacing = pacingFor(params, gate.connectionId);
  if (decision.mode === 'live') await assertPacingAllowed(runtime, pacing);
  try {
    const { result, reports } = await runGated(params, decision);
    if (decision.mode === 'live') {
      const submitted = reports.filter((r) => r.submitted).map((r) => r.operation);
      await settleLiveRun(runtime, { ...pacing, submittedOperations: submitted });
    }
    return { channel, mode: decision.mode, reason: decision.reason, reports, result };
  } catch (failure) {
    if (decision.mode === 'live') {
      await settleLiveRun(runtime, { ...pacing, submittedOperations: [], failure });
    }
    throw failure;
  }
}

/** Runs one operation under the consent, circuit, pacing and dry-run gates. */
export function runAutomatedOperation(params: AutomationRunParams): Promise<AutomationRunResult> {
  return executeGated(params, params.runtime.dryRun);
}

/** The operator dry run: never submits, whatever the runtime flag says. */
export function runAutomationDryRun(params: AutomationRunParams): Promise<AutomationRunResult> {
  return executeGated(params, true);
}
