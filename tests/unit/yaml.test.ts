import { describe, expect, it } from 'vitest';
import { parseInstruction } from '~/lib/instruction/yaml';

describe('parseInstruction', () => {
  it('parses a valid generic instruction', () => {
    const yaml = `
id: clean-kitchen
name: Clean the Kitchen
steps:
  - id: clear-counter
    text: Clear the counter
  - id: wipe-surfaces
    text: Wipe all surfaces
    duration: 10m
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const data = result.data;
      expect(data.id).toBe('clean-kitchen');
      expect(data.name).toBe('Clean the Kitchen');
      expect(data.steps).toHaveLength(2);
      expect(data.steps[0]!.id).toBe('clear-counter');
      expect(data.steps[1]!.duration).toBe('10m');
    }
  });

  it('parses a valid recipe instruction', () => {
    const yaml = `
id: pasta-dinner
name: Pasta Dinner
type: recipe
ingredients:
  - Spaghetti
  - Marinara sauce
  - Parmesan
steps:
  - id: boil-water
    text: Bring water to a boil
    duration: 10m
  - id: cook-pasta
    text: Add pasta and cook
    duration: 8m
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.id).toBe('pasta-dinner');
      expect(result.data.type).toBe('recipe');
      expect('ingredients' in result.data).toBe(true);
      if ('ingredients' in result.data) {
        expect(result.data.ingredients).toEqual(['Spaghetti', 'Marinara sauce', 'Parmesan']);
      }
    }
  });

  it('parses instruction with all optional fields', () => {
    const yaml = `
id: complex-task
name: Complex Task
tags:
  - urgent
  - important
tools:
  - hammer
  - screwdriver
estimated_duration: 1h30m
steps:
  - id: s1
    text: Step one
    duration: 15m
    group: parallel-1
    optional: true
    sync_end: true
  - id: s2
    text: Step two
    image: photo.jpg
    instruction: sub-task
media:
  photo:
    image: photo.jpg
  clip:
    video: clip.mp4
instructions:
  sub-task:
    path: ./sub-task.yaml
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const data = result.data;
      expect(data.tags).toEqual(['urgent', 'important']);
      expect(data.tools).toEqual(['hammer', 'screwdriver']);
      expect(data.estimated_duration).toBe('1h30m');
      expect(data.steps[0]!.group).toBe('parallel-1');
      expect(data.steps[0]!.optional).toBe(true);
      expect(data.steps[0]!.sync_end).toBe(true);
      expect(data.steps[1]!.image).toBe('photo.jpg');
      expect(data.steps[1]!.instruction).toBe('sub-task');
      expect(data.media).toBeDefined();
      expect(data.instructions).toBeDefined();
    }
  });

  it('rejects empty YAML', () => {
    const result = parseInstruction('');
    expect(result.ok).toBe(false);
  });

  it('rejects YAML that is not a mapping', () => {
    const result = parseInstruction('- item1\n- item2');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]!.message).toContain('mapping');
    }
  });

  it('rejects YAML that is a scalar', () => {
    const result = parseInstruction('"just a string"');
    expect(result.ok).toBe(false);
  });

  it('rejects instruction without id', () => {
    const yaml = `
name: No ID
steps:
  - id: s1
    text: Step
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some(e => e.path === 'id')).toBe(true);
    }
  });

  it('rejects instruction without name', () => {
    const yaml = `
id: no-name
steps:
  - id: s1
    text: Step
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some(e => e.path === 'name')).toBe(true);
    }
  });

  it('rejects instruction without steps', () => {
    const yaml = `
id: no-steps
name: No Steps
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('rejects instruction with empty steps', () => {
    const yaml = `
id: empty-steps
name: Empty Steps
steps: []
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('rejects step without id', () => {
    const yaml = `
id: test
name: Test
steps:
  - text: Missing ID
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some(e => e.path.includes('0') && e.path.includes('id'))).toBe(true);
    }
  });

  it('rejects step without text', () => {
    const yaml = `
id: test
name: Test
steps:
  - id: s1
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('rejects unknown step keys', () => {
    const yaml = `
id: test
name: Test
steps:
  - id: s1
    text: Step
    unknown_field: true
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('rejects recipe without ingredients', () => {
    const yaml = `
id: recipe-no-ingredients
name: Recipe
type: recipe
steps:
  - id: s1
    text: Step
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some(e => e.path === 'ingredients')).toBe(true);
    }
  });

  it('rejects recipe with empty ingredients', () => {
    const yaml = `
id: recipe-empty-ingredients
name: Recipe
type: recipe
ingredients: []
steps:
  - id: s1
    text: Step
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('rejects unknown instruction type', () => {
    const yaml = `
id: unknown-type
name: Unknown
type: workout
steps:
  - id: s1
    text: Step
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some(e => e.path === 'type')).toBe(true);
    }
  });

  it('rejects invalid YAML syntax', () => {
    const result = parseInstruction('---\n[invalid yaml');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]!.path).toBe('(yaml)');
    }
  });

  it('rejects invalid duration in step', () => {
    const yaml = `
id: test
name: Test
steps:
  - id: s1
    text: Step
    duration: invalid
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('rejects invalid duration in estimated_duration', () => {
    const yaml = `
id: test
name: Test
estimated_duration: bad
steps:
  - id: s1
    text: Step
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('rejects unknown root-level keys', () => {
    const yaml = `
id: test
name: Test
unknown_key: value
steps:
  - id: s1
    text: Step
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
  });

  it('provides path-aware errors for nested fields', () => {
    const yaml = `
id: test
name: Test
steps:
  - id: s1
    text: Step
    duration: bad-duration
  - id: s2
    text: Step 2
`;
    const result = parseInstruction(yaml);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some(e => e.path.includes('0'))).toBe(true);
    }
  });
});
