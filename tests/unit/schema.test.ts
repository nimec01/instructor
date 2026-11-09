import { describe, expect, it } from 'vitest';
import {
  DurationString,
  InstructionBaseSchema,
  MediaAssetIdSchema,
  RecipeInstructionSchema,
  StepSchema,
} from '~/lib/instruction/schema';

describe('durationString', () => {
  it('accepts minutes only', () => {
    expect(DurationString.parse('10m')).toBe('10m');
  });

  it('accepts hours and minutes', () => {
    expect(DurationString.parse('1h30m')).toBe('1h30m');
  });

  it('accepts seconds only', () => {
    expect(DurationString.parse('45s')).toBe('45s');
  });

  it('accepts all components', () => {
    expect(DurationString.parse('2h15m30s')).toBe('2h15m30s');
  });

  it('accepts hours only', () => {
    expect(DurationString.parse('3h')).toBe('3h');
  });

  it('rejects empty string', () => {
    expect(() => DurationString.parse('')).toThrow();
  });

  it('rejects plain numbers', () => {
    expect(() => DurationString.parse('600')).toThrow();
  });

  it('rejects text after valid duration', () => {
    expect(() => DurationString.parse('10min')).toThrow();
  });

  it('rejects negative values', () => {
    expect(() => DurationString.parse('-10m')).toThrow();
  });

  it('rejects decimal values', () => {
    expect(() => DurationString.parse('1.5h')).toThrow();
  });
});

describe('stepSchema', () => {
  const validStep = { id: 'step-1', text: 'Do something' };

  it('accepts minimal valid step', () => {
    expect(StepSchema.parse(validStep)).toEqual(validStep);
  });

  it('accepts step with all fields', () => {
    const full = {
      id: 'step-1',
      text: 'Do something',
      duration: '10m',
      image: '0192abcd-1234-7abc-8def-0123456789ab',
      video: '0192abcd-1234-7abc-8def-0123456789ac',
      instruction: 'sub-instruction',
      sync_end: true,
      group: 'concurrent-1',
      optional: true,
    };
    expect(StepSchema.parse(full)).toEqual(full);
  });

  it('accepts step without id', () => {
    expect(StepSchema.parse({ text: 'Do something' })).toEqual({ text: 'Do something' });
  });

  it('rejects step without text', () => {
    expect(() => StepSchema.parse({ id: 'step-1' })).toThrow();
  });

  it('rejects unknown keys', () => {
    expect(() => StepSchema.parse({ ...validStep, unknown: true })).toThrow();
  });
});

describe('mediaAssetIdSchema', () => {
  it('accepts a UUID asset ID', () => {
    expect(MediaAssetIdSchema.parse('0192abcd-1234-7abc-8def-0123456789ab')).toBe('0192abcd-1234-7abc-8def-0123456789ab');
  });

  it('rejects media paths and URLs', () => {
    expect(() => MediaAssetIdSchema.parse('photo.jpg')).toThrow();
    expect(() => MediaAssetIdSchema.parse('https://example.com/photo.jpg')).toThrow();
    expect(() => MediaAssetIdSchema.parse('data:image/png;base64,abc')).toThrow();
  });
});

describe('instructionBaseSchema', () => {
  const validInstruction = {
    name: 'Test Instruction',
    steps: [
      { id: 's1', text: 'Step one' },
    ],
  };

  it('accepts minimal valid instruction', () => {
    expect(InstructionBaseSchema.parse(validInstruction)).toEqual(validInstruction);
  });

  it('accepts instruction with all optional fields', () => {
    const full = {
      ...validInstruction,
      type: 'recipe',
      tags: ['cooking', 'dinner'],
      tools: ['pot', 'pan'],
      estimated_duration: '30m',
      steps: [
        { id: 's1', text: 'Step one', image: '0192abcd-1234-7abc-8def-0123456789ab' },
      ],
    };
    expect(InstructionBaseSchema.parse(full)).toEqual(full);
  });

  it('accepts named optional tools alongside legacy strings', () => {
    const instruction = {
      ...validInstruction,
      tools: [
        'pot',
        { name: 'scale', optional: true },
      ],
    };

    expect(InstructionBaseSchema.parse(instruction)).toEqual(instruction);
  });

  it('accepts named optional ingredients alongside legacy strings', () => {
    const recipe = {
      name: 'Pasta Dinner',
      type: 'recipe',
      ingredients: [
        'pasta',
        { name: 'parmesan', optional: true },
      ],
      steps: [
        { id: 's1', text: 'Boil water' },
      ],
    };

    expect(RecipeInstructionSchema.parse(recipe)).toEqual(recipe);
  });

  it('rejects instruction with an id key', () => {
    // A document-level id is no longer part of the format; the schema is
    // strict and treats it as an unknown key.
    expect(() => InstructionBaseSchema.parse({ ...validInstruction, id: 'x' })).toThrow();
  });

  it('rejects instruction without name', () => {
    const { name: _, ...noName } = validInstruction;
    expect(() => InstructionBaseSchema.parse(noName)).toThrow();
  });

  it('rejects instruction without steps', () => {
    expect(() => InstructionBaseSchema.parse({ name: 'X' })).toThrow();
  });

  it('rejects instruction with empty steps array', () => {
    expect(() => InstructionBaseSchema.parse({ name: 'X', steps: [] })).toThrow();
  });

  it('rejects step with invalid duration', () => {
    expect(() => InstructionBaseSchema.parse({
      ...validInstruction,
      estimated_duration: 'invalid',
    })).toThrow();
  });
});

describe('recipeInstructionSchema', () => {
  const validRecipe = {
    name: 'Pasta Dinner',
    type: 'recipe',
    ingredients: ['pasta', 'sauce'],
    steps: [
      { id: 's1', text: 'Boil water' },
    ],
  };

  it('accepts valid recipe', () => {
    expect(RecipeInstructionSchema.parse(validRecipe)).toEqual(validRecipe);
  });

  it('rejects recipe without ingredients', () => {
    const { ingredients: _, ...noIngredients } = validRecipe;
    expect(() => RecipeInstructionSchema.parse(noIngredients)).toThrow();
  });

  it('rejects recipe with empty ingredients', () => {
    expect(() => RecipeInstructionSchema.parse({ ...validRecipe, ingredients: [] })).toThrow();
  });

  it('rejects recipe without type: recipe', () => {
    expect(() => RecipeInstructionSchema.parse({ ...validRecipe, type: 'chore' })).toThrow();
  });
});
