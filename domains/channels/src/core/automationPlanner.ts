import { ValidationError } from '#generic/errors.js';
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
): PlannedStep[] {
  return steps.map((step) => planStep(recipe, step, vars));
}

export function planOperation(
  recipe: AutomationRecipe,
  operation: AutomationOperation,
  vars: PlanVars,
): PlannedStep[] {
  const steps = recipe.operations[operation];
  if (!steps) throw new ConnectorUnsupportedOperationError(recipe.channel, operation);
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
): string {
  return template.replaceAll(PLACEHOLDER, (_match, name: string) => {
    const value = vars[name];
    if (value === undefined) {
      throw new ValidationError(`Automation recipe needs a value for "${name}"`);
    }
    return encode(value);
  });
}

function assertOnOrigin(recipe: AutomationRecipe, rawUrl: string): void {
  const url = new URL(rawUrl);
  if (url.origin !== recipe.origin) {
    throw new ValidationError(
      `Automation URL for ${recipe.channel} must stay on the recipe origin`,
    );
  }
}

function planStep(recipe: AutomationRecipe, step: RecipeStep, vars: PlanVars): PlannedStep {
  const url = step.url ? renderTemplate(step.url, vars, encodeURIComponent) : undefined;
  if (url) assertOnOrigin(recipe, url);
  return {
    id: step.id,
    action: step.action,
    url,
    selector: step.selector,
    value: step.value === undefined ? undefined : renderTemplate(step.value, vars, (v) => v),
    waitMs: step.waitMs,
    submit: step.submit === true,
    sensitive: step.sensitive === true,
  };
}
