import type { WizardState } from '~/lib/editor/types';
import { describe, expect, it } from 'vitest';
import { addStep, applyTemplate, createEmptyWizardState, removeStep, wizardToYaml, yamlToWizard } from '~/lib/editor/conversion';
import { parseInstruction } from '~/lib/instruction/yaml';

function firstStep(state: WizardState): NonNullable<WizardState['steps'][number]> {
  return state.steps[0]!;
}

describe('editor conversion', () => {
  describe('createEmptyWizardState', () => {
    it('returns a wizard state with empty fields and one empty step', () => {
      const state = createEmptyWizardState();

      expect(state.id).toBe('');
      expect(state.name).toBe('');
      expect(state.type).toBe('');
      expect(state.tags).toBe('');
      expect(state.tools).toBe('');
      expect(state.estimated_duration).toBe('');
      expect(state.steps).toHaveLength(1);
      expect(firstStep(state).id).toBe('');
      expect(firstStep(state).text).toBe('');
      expect(state.ingredients).toBe('');
      expect(state.media).toEqual({});
    });
  });

  describe('applyTemplate', () => {
    it('applies the recipe template with type, ingredients, and two steps', () => {
      const state = applyTemplate('recipe');

      expect(state.type).toBe('recipe');
      expect(state.steps).toHaveLength(2);
      expect(firstStep(state).text).toBe('');
      expect(state.steps[1]!.text).toBe('');
    });

    it('applies the chore template with empty type and one step', () => {
      const state = applyTemplate('chore');

      expect(state.type).toBe('');
      expect(state.steps).toHaveLength(1);
      expect(firstStep(state).text).toBe('');
    });
  });

  describe('wizardToYaml', () => {
    it('generates valid YAML for a generic instruction', () => {
      const state = createEmptyWizardState();
      state.id = 'test-id';
      state.name = 'Test Instruction';
      firstStep(state).id = 'step-1';
      firstStep(state).text = 'Do something';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.id).toBe('test-id');
        expect(result.data.name).toBe('Test Instruction');
        expect(result.data.steps).toHaveLength(1);
        expect(result.data.steps[0]!.id).toBe('step-1');
        expect(result.data.steps[0]!.text).toBe('Do something');
      }
    });

    it('generates valid YAML for a recipe instruction with ingredients', () => {
      const state = applyTemplate('recipe');
      state.id = 'recipe-1';
      state.name = 'My Recipe';
      state.ingredients = 'Flour, Sugar, Butter';
      firstStep(state).id = 'step-1';
      firstStep(state).text = 'Mix ingredients';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok && result.data.type === 'recipe') {
        expect(result.data.ingredients).toEqual(['Flour', 'Sugar', 'Butter']);
      }
    });

    it('includes duration when set on a step', () => {
      const state = createEmptyWizardState();
      state.id = 'dur-test';
      state.name = 'Duration Test';
      firstStep(state).id = 's1';
      firstStep(state).text = 'Step one';
      firstStep(state).duration = '10m';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.steps[0]!.duration).toBe('10m');
      }
    });

    it('includes optional flag when set', () => {
      const state = createEmptyWizardState();
      state.id = 'opt-test';
      state.name = 'Optional Test';
      firstStep(state).id = 's1';
      firstStep(state).text = 'Optional step';
      firstStep(state).optional = true;

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.steps[0]!.optional).toBe(true);
      }
    });

    it('includes group when set', () => {
      const state = createEmptyWizardState();
      state.id = 'grp-test';
      state.name = 'Group Test';
      firstStep(state).id = 's1';
      firstStep(state).text = 'Grouped step';
      firstStep(state).group = 'parallel';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.steps[0]!.group).toBe('parallel');
      }
    });

    it('omits empty optional fields from the YAML output', () => {
      const state = createEmptyWizardState();
      state.id = 'clean';
      state.name = 'Clean';
      firstStep(state).id = 's1';
      firstStep(state).text = 'Do it';

      const yaml = wizardToYaml(state);

      expect(yaml).not.toContain('tags:');
      expect(yaml).not.toContain('tools:');
      expect(yaml).not.toContain('type:');
      expect(yaml).not.toContain('ingredients:');
    });
  });

  describe('yamlToWizard', () => {
    it('parses a generic instruction into wizard state', () => {
      const yaml = `id: test-id
name: Test Instruction
tags:
  - daily
  - quick
tools:
  - Hammer
  - Nails
estimated_duration: 15m
steps:
  - id: step-1
    text: Do something
    duration: 5m
    optional: true
    group: work
`;

      const result = yamlToWizard(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.id).toBe('test-id');
        expect(result.data.name).toBe('Test Instruction');
        expect(result.data.tags).toBe('daily, quick');
        expect(result.data.tools).toBe('Hammer, Nails');
        expect(result.data.estimated_duration).toBe('15m');
        expect(result.data.steps).toHaveLength(1);
        expect(firstStep(result.data).id).toBe('step-1');
        expect(firstStep(result.data).text).toBe('Do something');
        expect(firstStep(result.data).duration).toBe('5m');
        expect(firstStep(result.data).optional).toBe(true);
        expect(firstStep(result.data).group).toBe('work');
      }
    });

    it('parses a recipe instruction with ingredients', () => {
      const yaml = `id: pasta
name: Pasta
type: recipe
ingredients:
  - Spaghetti
  - Marinara
steps:
  - id: boil
    text: Boil water
`;

      const result = yamlToWizard(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.type).toBe('recipe');
        expect(result.data.ingredients).toBe('Spaghetti, Marinara');
      }
    });

    it('returns errors for invalid YAML', () => {
      const result = yamlToWizard('not: valid: yaml: [[[');

      expect(result.ok).toBe(false);
    });

    it('returns errors for YAML that fails schema validation', () => {
      const yaml = `id: bad
name: Bad
steps: []
`;

      const result = yamlToWizard(yaml);

      expect(result.ok).toBe(false);
    });
  });

  describe('addStep', () => {
    it('appends a new empty step to the state', () => {
      const state = createEmptyWizardState();
      state.id = 'add-test';
      state.name = 'Add Test';
      firstStep(state).id = 's1';
      firstStep(state).text = 'First';

      const next = addStep(state);

      expect(next.steps).toHaveLength(2);
      expect(next.steps[1]!.id).toBe('');
      expect(next.steps[1]!.text).toBe('');
    });
  });

  describe('removeStep', () => {
    it('removes the step at the given index', () => {
      const state = createEmptyWizardState();
      state.id = 'rm-test';
      state.name = 'Remove Test';
      firstStep(state).id = 's1';
      firstStep(state).text = 'First';

      const withAdded = addStep(state);
      withAdded.steps[1]!.id = 's2';
      withAdded.steps[1]!.text = 'Second';

      const next = removeStep(withAdded, 0);

      expect(next.steps).toHaveLength(1);
      expect(firstStep(next).id).toBe('s2');
    });
  });

  describe('round-trip', () => {
    it('preserves data through wizard -> YAML -> wizard', () => {
      const original = applyTemplate('recipe');
      original.id = 'round-trip';
      original.name = 'Round Trip Recipe';
      original.tools = 'Whisk, Bowl';
      original.estimated_duration = '30m';
      original.ingredients = 'Eggs, Milk, Flour';
      firstStep(original).id = 'mix';
      firstStep(original).text = 'Mix the batter';
      firstStep(original).duration = '10m';
      original.steps[1]!.id = 'bake';
      original.steps[1]!.text = 'Bake in oven';
      original.steps[1]!.duration = '20m';

      const yaml = wizardToYaml(original);
      const roundTripped = yamlToWizard(yaml);

      expect(roundTripped.ok).toBe(true);
      if (roundTripped.ok) {
        expect(roundTripped.data.id).toBe('round-trip');
        expect(roundTripped.data.name).toBe('Round Trip Recipe');
        expect(roundTripped.data.type).toBe('recipe');
        expect(roundTripped.data.tools).toBe('Whisk, Bowl');
        expect(roundTripped.data.estimated_duration).toBe('30m');
        expect(roundTripped.data.ingredients).toBe('Eggs, Milk, Flour');
        expect(roundTripped.data.steps).toHaveLength(2);
        expect(firstStep(roundTripped.data).id).toBe('mix');
        expect(firstStep(roundTripped.data).duration).toBe('10m');
        expect(roundTripped.data.steps[1]!.id).toBe('bake');
        expect(roundTripped.data.steps[1]!.duration).toBe('20m');
      }
    });
  });
});
