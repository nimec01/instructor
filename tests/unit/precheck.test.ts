import type { Instruction, InstructionBase } from '~/lib/instruction/schema';
import type { PreCheckState } from '~/lib/playback/precheck';
import { describe, expect, it } from 'vitest';
import { createPreCheckItems, initialPreCheckState, isPreCheckSatisfied } from '~/lib/playback/precheck';

const RECIPE: Instruction = {
  name: 'Pasta',
  type: 'recipe',
  ingredients: ['Spaghetti', 'Marinara'],
  tools: ['Pot', 'Colander'],
  steps: [
    { id: 's1', text: 'Boil water' },
  ],
};

const CHORE: InstructionBase = {
  name: 'Clean',
  tools: ['Cloth'],
  steps: [
    { id: 's1', text: 'Wipe' },
  ],
};

const NO_ITEMS: InstructionBase = {
  name: 'Minimal',
  steps: [
    { id: 's1', text: 'Do thing' },
  ],
};

describe('precheck', () => {
  describe('createPreCheckItems', () => {
    it('marks named optional tools and ingredients as optional while keeping legacy entries required', () => {
      const instruction: Instruction = {
        name: 'Optional pasta',
        type: 'recipe',
        tools: [
          'Pot',
          { name: 'Scale', optional: true },
        ],
        ingredients: [
          'Pasta',
          { name: 'Parmesan', optional: true },
        ],
        steps: [
          { id: 's1', text: 'Cook' },
        ],
      };

      expect(createPreCheckItems(instruction)).toEqual([
        {
          id: 'tool-0',
          type: 'tool',
          name: 'Pot',
          required: true,
        },
        {
          id: 'tool-1',
          type: 'tool',
          name: 'Scale',
          required: false,
        },
        {
          id: 'ingredient-2',
          type: 'ingredient',
          name: 'Pasta',
          required: true,
        },
        {
          id: 'ingredient-3',
          type: 'ingredient',
          name: 'Parmesan',
          required: false,
        },
      ]);
    });

    it('extracts tools as required items', () => {
      const items = createPreCheckItems(CHORE);

      expect(items).toEqual([
        {
          id: 'tool-0',
          type: 'tool',
          name: 'Cloth',
          required: true,
        },
      ]);
    });

    it('extracts both tools and ingredients from a recipe', () => {
      const items = createPreCheckItems(RECIPE);

      expect(items).toEqual([
        {
          id: 'tool-0',
          type: 'tool',
          name: 'Pot',
          required: true,
        },
        {
          id: 'tool-1',
          type: 'tool',
          name: 'Colander',
          required: true,
        },
        {
          id: 'ingredient-2',
          type: 'ingredient',
          name: 'Spaghetti',
          required: true,
        },
        {
          id: 'ingredient-3',
          type: 'ingredient',
          name: 'Marinara',
          required: true,
        },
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
      expect(state.confirmedItemIds).toEqual([]);
      expect(state.acknowledgedMissingItemIds).toEqual([]);
      expect(state.skippedItemIds).toEqual([]);
    });
  });

  describe('isPreCheckSatisfied', () => {
    it('does not block on optional items but still requires required items to be resolved', () => {
      const items = createPreCheckItems({
        name: 'Optional task',
        tools: [
          { name: 'Optional brush', optional: true },
          'Required cloth',
        ],
        steps: [
          { id: 's1', text: 'Clean' },
        ],
      });
      const state = initialPreCheckState(items);

      expect(isPreCheckSatisfied(state)).toBe(false);
      expect(isPreCheckSatisfied({
        ...state,
        confirmedItemIds: [items[1]!.id],
      })).toBe(true);
    });

    it('keeps same-named required and optional items independent', () => {
      const state = initialPreCheckState(createPreCheckItems({
        name: 'Same-named tools',
        tools: [
          { name: 'Scale', optional: true },
          'Scale',
        ],
        steps: [
          { id: 's1', text: 'Measure' },
        ],
      }));

      expect(state.items[0]!.id).not.toBe(state.items[1]!.id);
      expect(isPreCheckSatisfied({
        ...state,
        confirmedItemIds: [state.items[1]!.id],
      })).toBe(true);
    });

    it('returns true when no items exist', () => {
      const state: PreCheckState = {
        items: [],
        confirmedItemIds: [],
        acknowledgedMissingItemIds: [],
        skippedItemIds: [],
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
          {
            id: 'tool-0',
            type: 'tool',
            name: 'Pot',
            required: true,
          },
          {
            id: 'ingredient-1',
            type: 'ingredient',
            name: 'Pasta',
            required: true,
          },
        ],
        confirmedItemIds: ['tool-0', 'ingredient-1'],
        acknowledgedMissingItemIds: [],
        skippedItemIds: [],
      };

      expect(isPreCheckSatisfied(state)).toBe(true);
    });

    it('returns true when all required items are acknowledged as missing', () => {
      const state: PreCheckState = {
        items: [
          {
            id: 'tool-0',
            type: 'tool',
            name: 'Pot',
            required: true,
          },
        ],
        confirmedItemIds: [],
        acknowledgedMissingItemIds: ['tool-0'],
        skippedItemIds: [],
      };

      expect(isPreCheckSatisfied(state)).toBe(true);
    });

    it('returns true when required items are a mix of confirmed and acknowledged', () => {
      const state: PreCheckState = {
        items: [
          {
            id: 'tool-0',
            type: 'tool',
            name: 'Pot',
            required: true,
          },
          {
            id: 'ingredient-1',
            type: 'ingredient',
            name: 'Pasta',
            required: true,
          },
        ],
        confirmedItemIds: ['tool-0'],
        acknowledgedMissingItemIds: ['ingredient-1'],
        skippedItemIds: [],
      };

      expect(isPreCheckSatisfied(state)).toBe(true);
    });

    it('returns false when some required items are neither confirmed nor acknowledged', () => {
      const state: PreCheckState = {
        items: [
          {
            id: 'tool-0',
            type: 'tool',
            name: 'Pot',
            required: true,
          },
          {
            id: 'ingredient-1',
            type: 'ingredient',
            name: 'Pasta',
            required: true,
          },
          {
            id: 'tool-2',
            type: 'tool',
            name: 'Colander',
            required: true,
          },
        ],
        confirmedItemIds: ['tool-0'],
        acknowledgedMissingItemIds: [],
        skippedItemIds: [],
      };

      expect(isPreCheckSatisfied(state)).toBe(false);
    });
  });
});
