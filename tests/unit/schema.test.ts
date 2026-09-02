import { describe, expect, it } from 'vitest';
import {
  DurationString,
  InstructionBaseSchema,
  MediaAssetSchema,
  NestedInstructionRefSchema,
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
      image: 'photo.jpg',
      video: 'clip.mp4',
      instruction: 'sub-instruction',
      sync_end: true,
      group: 'concurrent-1',
      optional: true,
    };
    expect(StepSchema.parse(full)).toEqual(full);
  });

  it('rejects step without id', () => {
    expect(() => StepSchema.parse({ text: 'Do something' })).toThrow();
  });

  it('rejects step without text', () => {
    expect(() => StepSchema.parse({ id: 'step-1' })).toThrow();
  });

  it('rejects unknown keys', () => {
    expect(() => StepSchema.parse({ ...validStep, unknown: true })).toThrow();
  });
});

describe('mediaAssetSchema', () => {
  it('accepts image only', () => {
    expect(MediaAssetSchema.parse({ image: 'photo.jpg' })).toEqual({ image: 'photo.jpg' });
  });

  it('accepts video only', () => {
    expect(MediaAssetSchema.parse({ video: 'clip.mp4' })).toEqual({ video: 'clip.mp4' });
  });

  it('accepts both image and video', () => {
    expect(MediaAssetSchema.parse({ image: 'a.jpg', video: 'b.mp4' })).toEqual({ image: 'a.jpg', video: 'b.mp4' });
  });

  it('accepts empty object', () => {
    expect(MediaAssetSchema.parse({})).toEqual({});
  });

  it('rejects unknown keys', () => {
    expect(() => MediaAssetSchema.parse({ audio: 'sound.mp3' })).toThrow();
  });
});

describe('nestedInstructionRefSchema', () => {
  it('accepts empty object', () => {
    expect(NestedInstructionRefSchema.parse({})).toEqual({});
  });

  it('accepts path', () => {
    expect(NestedInstructionRefSchema.parse({ path: './sub.yaml' })).toEqual({ path: './sub.yaml' });
  });

  it('rejects unknown keys', () => {
    expect(() => NestedInstructionRefSchema.parse({ id: 'x' })).toThrow();
  });
});

describe('instructionBaseSchema', () => {
  const validInstruction = {
    id: 'test-instruction',
    name: 'Test Instruction',
    steps: [{ id: 's1', text: 'Step one' }],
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
      media: { photo: { image: 'photo.jpg' } },
      instructions: { sub: { path: './sub.yaml' } },
    };
    expect(InstructionBaseSchema.parse(full)).toEqual(full);
  });

  it('rejects instruction without id', () => {
    const { id: _, ...noId } = validInstruction;
    expect(() => InstructionBaseSchema.parse(noId)).toThrow();
  });

  it('rejects instruction without name', () => {
    const { name: _, ...noName } = validInstruction;
    expect(() => InstructionBaseSchema.parse(noName)).toThrow();
  });

  it('rejects instruction without steps', () => {
    expect(() => InstructionBaseSchema.parse({ id: 'x', name: 'X' })).toThrow();
  });

  it('rejects instruction with empty steps array', () => {
    expect(() => InstructionBaseSchema.parse({ id: 'x', name: 'X', steps: [] })).toThrow();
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
    id: 'pasta',
    name: 'Pasta Dinner',
    type: 'recipe',
    ingredients: ['pasta', 'sauce'],
    steps: [{ id: 's1', text: 'Boil water' }],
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
