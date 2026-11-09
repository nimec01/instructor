import type { WizardState } from '~/lib/editor/types';
import { describe, expect, it } from 'vitest';
import {
  addStep,
  applyTemplate,
  createEmptyWizardState,
  removeStep,
  wizardToYaml,
  yamlToWizard,
} from '~/lib/editor/conversion';
import { parseInstruction } from '~/lib/instruction/yaml';

function firstStep(state: WizardState): NonNullable<WizardState['steps'][number]> {
  return state.steps[0]!;
}

describe('editor conversion', () => {
  describe('createEmptyWizardState', () => {
    it('returns a wizard state with empty fields and one empty step', () => {
      const state = createEmptyWizardState();

      expect(state.name).toBe('');
      expect(state.type).toBe('');
      expect(state.tags).toBe('');
      expect(state.tools).toEqual([]);
      expect(state.estimated_duration).toBe('');
      expect(state.steps).toHaveLength(1);
      expect(firstStep(state).id).toBe('');
      expect(firstStep(state).text).toBe('');
      expect(state.ingredients).toEqual([]);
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
      state.name = 'Test Instruction';
      firstStep(state).id = 'step-1';
      firstStep(state).text = 'Do something';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.name).toBe('Test Instruction');
        expect(result.data.steps).toHaveLength(1);
        expect(result.data.steps[0]!.id).toBe('step-1');
        expect(result.data.steps[0]!.text).toBe('Do something');
      }
    });

    it('generates a valid recipe instruction with ingredients', () => {
      const state = createEmptyWizardState();
      state.name = 'My Recipe';
      state.type = 'recipe';
      state.ingredients = ['Flour', 'Sugar', 'Butter'].map(name => ({ name, optional: false }));
      firstStep(state).id = 'step-1';
      firstStep(state).text = 'Mix ingredients';
      firstStep(state).duration = '10m';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.name).toBe('My Recipe');
        expect(result.data.type).toBe('recipe');
        expect('ingredients' in result.data && Array.isArray(result.data.ingredients)
          ? result.data.ingredients
          : undefined).toEqual(['Flour', 'Sugar', 'Butter']);
        expect(result.data.steps).toHaveLength(1);
        expect(result.data.steps[0]!.id).toBe('step-1');
      }
    });

    it('includes duration when set on a step', () => {
      const state = createEmptyWizardState();
      state.name = 'Duration Test';
      firstStep(state).id = 's1';
      firstStep(state).text = 'Do it';
      firstStep(state).duration = '5m';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.steps[0]!.duration).toBe('5m');
      }
    });

    it('includes optional flag when set', () => {
      const state = createEmptyWizardState();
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
      state.name = 'Group Test';
      firstStep(state).id = 's1';
      firstStep(state).text = 'Grouped step';
      firstStep(state).group = 'work';

      const yaml = wizardToYaml(state);
      const result = parseInstruction(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.steps[0]!.group).toBe('work');
      }
    });

    it('omits empty optional fields from the YAML output', () => {
      const state = createEmptyWizardState();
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
      const yaml = `name: Test Instruction
steps:
  - id: step-1
    text: Do something
`;

      const result = yamlToWizard(yaml);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.name).toBe('Test Instruction');
        expect(result.data.steps).toHaveLength(1);
        expect(firstStep(result.data).id).toBe('step-1');
        expect(firstStep(result.data).text).toBe('Do something');
      }
    });

    it('parses a recipe instruction with ingredients', () => {
      const yaml = `name: Pasta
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
        expect(result.data.ingredients).toEqual([
          { name: 'Spaghetti', optional: false },
          { name: 'Marinara', optional: false },
        ]);
      }
    });

    it('returns errors for invalid YAML', () => {
      const result = yamlToWizard('not: valid: yaml: [[[');

      expect(result.ok).toBe(false);
    });

    it('returns errors for YAML that fails schema validation', () => {
      const yaml = `name: Bad
steps: []
`;

      const result = yamlToWizard(yaml);

      expect(result.ok).toBe(false);
    });
  });

  describe('addStep', () => {
    it('appends a new empty step to the state', () => {
      const state = createEmptyWizardState();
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
    it('preserves optional tools and ingredients through YAML and wizard conversion', () => {
      const yaml = `name: Optional Pasta
type: recipe
tools:
  - Pot
  - name: Colander
    optional: true
ingredients:
  - Pasta
  - name: Parmesan
    optional: true
steps:
  - id: cook
    text: Cook the pasta
`;

      const wizard = yamlToWizard(yaml);

      expect(wizard.ok).toBe(true);
      if (!wizard.ok)
        return;

      expect(wizard.data.tools).toEqual([
        { name: 'Pot', optional: false },
        { name: 'Colander', optional: true },
      ]);
      expect(wizard.data.ingredients).toEqual([
        { name: 'Pasta', optional: false },
        { name: 'Parmesan', optional: true },
      ]);

      const roundTripped = yamlToWizard(wizardToYaml(wizard.data));

      expect(roundTripped.ok).toBe(true);
      if (roundTripped.ok) {
        expect(roundTripped.data.tools).toEqual(wizard.data.tools);
        expect(roundTripped.data.ingredients).toEqual(wizard.data.ingredients);
      }
    });

    it('preserves data through wizard -> YAML -> wizard', () => {
      const original = applyTemplate('recipe');
      original.name = 'Round Trip Recipe';
      original.ingredients = ['Eggs', 'Milk', 'Flour'].map(name => ({ name, optional: false }));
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
        expect(roundTripped.data.name).toBe('Round Trip Recipe');
        expect(roundTripped.data.type).toBe('recipe');
        expect(roundTripped.data.ingredients).toEqual([
          { name: 'Eggs', optional: false },
          { name: 'Milk', optional: false },
          { name: 'Flour', optional: false },
        ]);
        expect(roundTripped.data.steps).toHaveLength(2);
        expect(firstStep(roundTripped.data).id).toBe('mix');
        expect(firstStep(roundTripped.data).duration).toBe('10m');
        expect(roundTripped.data.steps[1]!.id).toBe('bake');
        expect(roundTripped.data.steps[1]!.duration).toBe('20m');
      }
    });
  });
});
