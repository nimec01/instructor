import type { WizardItem, WizardState, WizardStep } from './types';
import type { InstructionItem } from '~/lib/instruction/schema';
import { dump as dumpYaml } from 'js-yaml';
import { parseInstruction } from '~/lib/instruction/yaml';

function emptyStep(): WizardStep {
  return {
    id: '',
    text: '',
    duration: '',
    image: '',
    video: '',
    instruction: '',
    sync_end: false,
    group: '',
    optional: false,
  };
}

export function createEmptyWizardState(): WizardState {
  return {
    name: '',
    type: '',
    tags: '',
    tools: [],
    estimated_duration: '',
    steps: [
      emptyStep(),
    ],
    ingredients: [],
  };
}

export function applyTemplate(template: 'recipe' | 'chore'): WizardState {
  const state = createEmptyWizardState();

  if (template === 'recipe') {
    state.type = 'recipe';
    state.steps = [
      emptyStep(),
      emptyStep(),
    ];
  }

  return state;
}

function cleanStepForYaml(step: WizardStep): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  if (step.id && step.id.trim())
    out.id = step.id;
  out.text = step.text;

  if (step.duration)
    out.duration = step.duration;
  if (step.image)
    out.image = step.image;
  if (step.video)
    out.video = step.video;
  if (step.instruction)
    out.instruction = step.instruction;
  if (step.sync_end)
    out.sync_end = true;
  if (step.group)
    out.group = step.group;
  if (step.optional)
    out.optional = true;

  return out;
}

function parseCommaSeparated(value: string): string[] | undefined {
  const items = value
    .split(',')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  return items.length > 0
    ? items
    : undefined;
}

function wizardItemsToYaml(items: WizardItem[]): (string | { name: string; optional: true })[] {
  return items
    .map(item => ({
      ...item,
      name: item.name.trim(),
    }))
    .filter(item => item.name.length > 0)
    .map(item => item.optional
      ? { name: item.name, optional: true as const }
      : item.name);
}

function yamlItemsToWizard(items: InstructionItem[] | undefined): WizardItem[] {
  return (items ?? []).map(item => typeof item === 'string'
    ? { name: item, optional: false }
    : { name: item.name, optional: item.optional ?? false });
}

export function wizardToYaml(state: WizardState): string {
  const doc: Record<string, unknown> = {};

  doc.name = state.name;

  if (state.type)
    doc.type = state.type;

  const tags = parseCommaSeparated(state.tags);
  if (tags)
    doc.tags = tags;

  const tools = wizardItemsToYaml(state.tools);
  if (tools.length > 0)
    doc.tools = tools;

  if (state.estimated_duration)
    doc.estimated_duration = state.estimated_duration;

  doc.steps = state.steps.map(cleanStepForYaml);

  if (state.type === 'recipe') {
    const ingredients = wizardItemsToYaml(state.ingredients);
    if (ingredients.length > 0)
      doc.ingredients = ingredients;
  }

  return dumpYaml(doc, { lineWidth: -1, noRefs: true });
}

export type WizardResult
  = | { ok: true; data: WizardState }
    | { ok: false; errors: string[] };

export function yamlToWizard(yamlText: string): WizardResult {
  const result = parseInstruction(yamlText);

  if (!result.ok) {
    return {
      ok: false,
      errors: result.errors.map(e => `${e.path}: ${e.message}`),
    };
  }

  const inst = result.data;
  const state = createEmptyWizardState();

  state.name = inst.name;
  state.type = inst.type ?? '';
  state.tags = inst.tags?.join(', ') ?? '';
  state.tools = yamlItemsToWizard(inst.tools);
  state.estimated_duration = inst.estimated_duration ?? '';

  state.steps = inst.steps.map((step) => {
    const wizardStep = emptyStep();
    wizardStep.id = step.id ?? '';
    wizardStep.text = step.text;
    if (step.duration)
      wizardStep.duration = step.duration as string;
    if (step.image)
      wizardStep.image = step.image;
    if (step.video)
      wizardStep.video = step.video;
    if (step.instruction)
      wizardStep.instruction = step.instruction;
    if (step.sync_end)
      wizardStep.sync_end = step.sync_end;
    if (step.group)
      wizardStep.group = step.group;
    if (step.optional)
      wizardStep.optional = step.optional;
    return wizardStep;
  });

  if (state.steps.length === 0)
    state.steps.push(emptyStep());

  if (inst.type === 'recipe' && 'ingredients' in inst) {
    state.ingredients = yamlItemsToWizard(inst.ingredients);
  }

  return { ok: true, data: state };
}

export function addStep(state: WizardState): WizardState {
  return {
    ...state,
    steps: [
      ...state.steps,
      emptyStep(),
    ],
  };
}

export function removeStep(state: WizardState, index: number): WizardState {
  const steps = state.steps.filter((_, i) => i !== index);
  return {
    ...state,
    steps: steps.length > 0
      ? steps
      : [
          emptyStep(),
        ],
  };
}
