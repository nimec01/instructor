import type { Instruction, InstructionBase } from '~/lib/instruction/schema';
import type { PreCheckState } from '~/lib/playback/precheck';
import { describe, expect, it } from 'vitest';
import { createPreCheckItems, initialPreCheckState, isPreCheckSatisfied } from '~/lib/playback/precheck';

const RECIPE: Instruction = {
  id: 'recipe-1',
  name: 'Pasta',
  type: 'recipe',
  ingredients: ['Spaghetti', 'Marinara'],
  tools: ['Pot', 'Colander'],
  steps: [{ id: 's1', text: 'Boil water' }],
};

const CHORE: InstructionBase = {
  id: 'chore-1',
  name: 'Clean',
  tools: ['Cloth'],
  steps: [{ id: 's1', text: 'Wipe' }],
};

const NO_ITEMS: InstructionBase = {
  id: 'minimal',
  name: 'Minimal',
  steps: [{ id: 's1', text: 'Do thing' }],
};

describe('precheck', () => {
  describe('createPreCheckItems', () => {
    it('extracts tools as required items', () => {
      const items = createPreCheckItems(CHORE);

      expect(items).toEqual([
        { type: 'tool', name: 'Cloth', required: true },
      ]);
    });

    it('extracts both tools and ingredients from a recipe', () => {
      const items = createPreCheckItems(RECIPE);

      expect(items).toEqual([
        { type: 'tool', name: 'Pot', required: true },
        { type: 'tool', name: 'Colander', required: true },
        { type: 'ingredient', name: 'Spaghetti', required: true },
        { type: 'ingredient', name: 'Marinara', required: true },
      ]);
    });

    it('returns an empty array when instruction has no tools or ingredients', () => {
      expect(createPreCheckItems(NO_ITEMS)).toEqual([]);
    });
  });

  describe('initialPreCheckState', () => {
    it('creates a state with all items unconfirmed and unacknowledged', () => {
      const items = createPreCheckItems(RECIPE);
      const state = initialPreCheckState(items);

      expect(state.items).toEqual(items);
      expect(state.confirmedItems).toEqual([]);
      expect(state.acknowledgedMissing).toEqual([]);
    });
  });

  describe('isPreCheckSatisfied', () => {
    it('returns true when no items exist', () => {
      const state: PreCheckState = {
        items: [],
        confirmedItems: [],
        acknowledgedMissing: [],
      };

      expect(isPreCheckSatisfied(state)).toBe(true);
    });

    it('returns false when required items exist but none are confirmed or acknowledged', () => {
      const state = initialPreCheckState(createPreCheckItems(CHORE));

      expect(isPreCheckSatisfied(state)).toBe(false);
    });

    it('returns true when all required items are confirmed', () => {
      const state: PreCheckState = {
        items: [
          { type: 'tool', name: 'Pot', required: true },
          { type: 'ingredient', name: 'Pasta', required: true },
        ],
        confirmedItems: ['Pot', 'Pasta'],
        acknowledgedMissing: [],
      };

      expect(isPreCheckSatisfied(state)).toBe(true);
    });

    it('returns true when all required items are acknowledged as missing', () => {
      const state: PreCheckState = {
        items: [
          { type: 'tool', name: 'Pot', required: true },
        ],
        confirmedItems: [],
        acknowledgedMissing: ['Pot'],
      };

      expect(isPreCheckSatisfied(state)).toBe(true);
    });

    it('returns true when required items are a mix of confirmed and acknowledged', () => {
      const state: PreCheckState = {
        items: [
          { type: 'tool', name: 'Pot', required: true },
          { type: 'ingredient', name: 'Pasta', required: true },
        ],
        confirmedItems: ['Pot'],
        acknowledgedMissing: ['Pasta'],
      };

      expect(isPreCheckSatisfied(state)).toBe(true);
    });

    it('returns false when some required items are neither confirmed nor acknowledged', () => {
      const state: PreCheckState = {
        items: [
          { type: 'tool', name: 'Pot', required: true },
          { type: 'ingredient', name: 'Pasta', required: true },
          { type: 'tool', name: 'Colander', required: true },
        ],
        confirmedItems: ['Pot'],
        acknowledgedMissing: [],
      };

      expect(isPreCheckSatisfied(state)).toBe(false);
    });
  });
});
