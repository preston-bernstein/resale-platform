import { err, ok, type Result, ValidationError } from '#generic/errors.js';
import { formatDollarsPlain } from '#generic/money/money.js';
import type {
  AutomationOperation,
  AutomationRecipe,
  RecipeStep,
  StepAction,
} from './automationRecipeTypes.js';
import { ConnectorUnsupportedOperationError } from './errors.js';

export type PlanVars = Readonly<Record<string, string>>;

export interface PlannedStep {
  readonly id: string;
  readonly action: StepAction;
  readonly url?: string | undefined;
  readonly selector?: string | undefined;
  readonly value?: string | undefined;
  readonly waitMs?: number | undefined;
  readonly submit: boolean;
  readonly sensitive: boolean;
  readonly optional: boolean;
}

export interface ListingVarsInput {
  itemId: string;
  title: string;
  description: string;
  conditionLabel: string;
  priceCents: number;
}

const PLACEHOLDER = /\{\{(\w+)\}\}/g;
const REDACTED = '<redacted>';

export function planSteps(
  recipe: AutomationRecipe,
  steps: readonly RecipeStep[],
  vars: PlanVars,
): Result<PlannedStep[], ValidationError> {
  const planned: PlannedStep[] = [];
  for (const step of steps) {
    const result = planStep(recipe, step, vars);
    if (!result.ok) return result;
    planned.push(result.value);
  }
  return ok(planned);
}

export function planOperation(
  recipe: AutomationRecipe,
  operation: AutomationOperation,
  vars: PlanVars,
): Result<PlannedStep[], ValidationError | ConnectorUnsupportedOperationError> {
  const steps = recipe.operations[operation];
  if (!steps) return err(new ConnectorUnsupportedOperationError(recipe.channel, operation));
  return planSteps(recipe, steps, vars);
}

/** What a report may show: no credential values and no URL query strings. */
export function redactStep(step: PlannedStep): PlannedStep {
  const url = step.url ? new URL(step.url) : null;
  return {
    ...step,
    url: url ? `${url.origin}${url.pathname}` : undefined,
    value: step.sensitive ? REDACTED : step.value,
  };
}

export function buildListingVars(input: ListingVarsInput): PlanVars {
  return {
    title: input.title,
    description: input.description,
    condition: input.conditionLabel,
    price: formatDollarsPlain(input.priceCents),
    priceCents: String(input.priceCents),
  };
}

function renderTemplate(
  template: string,
  vars: PlanVars,
  encode: (value: string) => string,
): Result<string, ValidationError> {
  const missing = [...template.matchAll(PLACEHOLDER)].find(
    ([, name = '']) => vars[name] === undefined,
  );
  if (missing) {
    return err(new ValidationError(`Automation recipe needs a value for "${missing[1]}"`));
  }
  return ok(template.replaceAll(PLACEHOLDER, (_match, name: string) => encode(vars[name] ?? '')));
}

function renderStepUrl(
  recipe: AutomationRecipe,
  template: string | undefined,
  vars: PlanVars,
): Result<string | undefined, ValidationError> {
  if (!template) return ok(undefined);
  const rendered = renderTemplate(template, vars, encodeURIComponent);
  if (!rendered.ok) return rendered;
  if (new URL(rendered.value).origin !== recipe.origin) {
    return err(
      new ValidationError(`Automation URL for ${recipe.channel} must stay on the recipe origin`),
    );
  }
  return rendered;
}

function planStep(
  recipe: AutomationRecipe,
  step: RecipeStep,
  vars: PlanVars,
): Result<PlannedStep, ValidationError> {
  const url = renderStepUrl(recipe, step.url, vars);
  if (!url.ok) return url;
  const value =
    step.value === undefined ? ok(undefined) : renderTemplate(step.value, vars, (v) => v);
  if (!value.ok) return value;
  return ok({
    id: step.id,
    action: step.action,
    url: url.value,
    selector: step.selector,
    value: value.value,
    waitMs: step.waitMs,
    submit: step.submit === true,
    sensitive: step.sensitive === true,
    optional: step.optional === true,
  });
}
